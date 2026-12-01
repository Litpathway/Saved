import { administrator } from "@/lib/auth";
import { error, sameOrigin } from "@/lib/security";
import { saveGalleryFile } from "@/lib/gallery-storage";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Forbidden", 403);
  if (!(await administrator())) return error("Unauthorized", 401);
  try {
    return Response.json(await saveGalleryFile(request), { status: 201 });
  } catch {
    return error("Upload failed. Check the file type, size and storage availability.");
  }
}
