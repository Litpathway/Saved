import ExcelJS from "exceljs";
import { trackingSchema } from "./validation";

export type ImportRow = { trackingNumber: string; origin: string; destination: string; loadedAt: Date; estimatedDelivery: Date };

export async function parseTrackingWorkbook(buffer: Buffer): Promise<ImportRow[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error("The workbook has no worksheets.");
  if (sheet.rowCount > 501 || sheet.columnCount > 50) throw new Error("Use a workbook with at most 500 data rows and 50 columns.");
  const headers = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, column) => {
    const name = cell.text.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    if (name) headers.set(name, column);
  });
  const columns = [headers.get("containernumber"), headers.get("origin"), headers.get("destination"), headers.get("loadingdate")];
  if (columns.some((column) => !column)) throw new Error("The first row must contain Container Number, Origin, Destination, and Loading Date headers.");
  const [numberCol, originCol, destinationCol, dateCol] = columns as number[];
  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  for (let i = 2; i <= sheet.rowCount; i++) {
    const row = sheet.getRow(i);
    if (!row.hasValues) continue;
    const rawNumber = row.getCell(numberCol).text.trim();
    const parsed = trackingSchema.safeParse(rawNumber);
    if (!parsed.success || !/^(?:(?:SL|GZ)\d{6,7}|[A-Z]{4}\d{7})$/.test(parsed.data))
      throw new Error(`Row ${i}: enter an SL/GZ manifest or an ISO container number (four letters and seven digits).`);
    if (seen.has(parsed.data)) throw new Error(`Row ${i}: ${parsed.data} appears more than once in the workbook.`);
    seen.add(parsed.data);
    const origin = row.getCell(originCol).text.trim();
    const destination = row.getCell(destinationCol).text.trim();
    if (!origin || !destination || origin.length > 160 || destination.length > 160)
      throw new Error(`Row ${i}: origin and destination are required and must be at most 160 characters.`);
    const value = row.getCell(dateCol).value;
    let loadedAt: Date;
    if (value instanceof Date) loadedAt = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
    else if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
      loadedAt = new Date(`${value.trim()}T00:00:00Z`);
      if (Number.isNaN(loadedAt.getTime()) || loadedAt.toISOString().slice(0, 10) !== value.trim()) throw new Error(`Row ${i}: invalid loading date.`);
    } else throw new Error(`Row ${i}: use an Excel date or YYYY-MM-DD for the loading date.`);
    if (Number.isNaN(loadedAt.getTime())) throw new Error(`Row ${i}: invalid loading date.`);
    rows.push({ trackingNumber: parsed.data, origin, destination, loadedAt, estimatedDelivery: new Date(loadedAt.getTime() + 60 * 86_400_000) });
  }
  if (!rows.length) throw new Error("The workbook contains no data rows.");
  return rows;
}

