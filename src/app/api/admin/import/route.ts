import { administrator } from "@/lib/auth";
import { db } from "@/lib/db";
import { containerStage } from "@/lib/container-tracking";
import { parseTrackingWorkbook } from "@/lib/tracking-import";
import { error, limit, sameOrigin } from "@/lib/security";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error("Forbidden", 403);
  const user = await administrator();
  if (!user) return error("Unauthorized", 401);
  if (!(await limit("admin-import:" + user.id, 10))) return error("Too many imports. Please wait.", 429);
  const length = Number(req.headers.get("content-length"));
  if (length > 2_100_000) return error("The workbook must be 2 MB or smaller.", 413);
  let file: FormDataEntryValue | null;
  try { file = (await req.formData()).get("file"); } catch { return error("Choose a valid Excel workbook."); }
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx") || file.size > 2_000_000)
    return error("Choose an .xlsx workbook no larger than 2 MB.");
  let rows;
  try { rows = await parseTrackingWorkbook(Buffer.from(await file.arrayBuffer())); }
  catch (e) { return error(e instanceof Error && /^(Row |The |Use )/.test(e.message) ? e.message : "Unable to read this workbook. Check that it is a valid .xlsx file."); }
  try {
    await db.$transaction(async (tx) => {
      const existing = await tx.shipment.findFirst({ where: { trackingNumber: { in: rows.map((row) => row.trackingNumber) } }, select: { trackingNumber: true } });
      if (existing) throw new Error(`Tracking number ${existing.trackingNumber} already exists. Remove it from the workbook and try again.`);
      for (const row of rows) {
        const shipment = await tx.shipment.create({ data: { ...row, method: "Sea", status: containerStage(row.loadedAt, row.estimatedDelivery), automaticTracking: true, manualOverride: false } });
        await tx.auditLog.create({ data: { actor: user.email, action: "shipment import", entityId: shipment.id } });
      }
    }, { timeout: 30000 });
    return Response.json({ count: rows.length }, { status: 201 });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Tracking number ")) return error(e.message, 409);
    return error("Unable to import. No records were saved; check for existing tracking numbers and try again.", 409);
  }
}
