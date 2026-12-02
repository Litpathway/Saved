import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { parseTrackingWorkbook } from "../src/lib/tracking-import";
import { trackingSchema } from "../src/lib/validation";

async function workbook(rows: unknown[][]) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Shipments");
  for (const row of rows) sheet.addRow(row);
  return Buffer.from(await book.xlsx.writeBuffer());
}
const header = ["Container Number", "Origin", "Destination", "Loading Date"];

test("imports Excel dates and computes a 60-day arrival", async () => {
  const rows = await parseTrackingWorkbook(await workbook([header, ["mscu1234567", "Yiwu", "Lagos", new Date("2026-01-01T00:00:00Z")], ["SL001198", "Yiwu", "Lagos", "2026-02-01"]]));
  assert.equal(rows[0].trackingNumber, "MSCU1234567");
  assert.equal(rows[0].estimatedDelivery.toISOString().slice(0, 10), "2026-03-02");
  assert.equal(rows[1].estimatedDelivery.toISOString().slice(0, 10), "2026-04-02");
  assert.equal(trackingSchema.parse("mscu1234567"), "MSCU1234567");
});

test("rejects duplicate numbers, invalid dates and missing headers", async () => {
  await assert.rejects(parseTrackingWorkbook(await workbook([header, ["SL001198", "Yiwu", "Lagos", "2026-01-01"], ["sl001198", "Yiwu", "Lagos", "2026-01-01"]])), /Row 3.*more than once/);
  await assert.rejects(parseTrackingWorkbook(await workbook([header, ["SL001198", "Yiwu", "Lagos", "2026-02-30"]])), /Row 2.*date/);
  await assert.rejects(parseTrackingWorkbook(await workbook([["Container", "Origin"]])), /first row/);
});
