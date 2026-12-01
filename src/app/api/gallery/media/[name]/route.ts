import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { galleryFile, galleryMetadata } from "@/lib/gallery-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ name: string }> }) {
  const { name } = await context.params;
  try {
    const file = galleryFile(name);
    const url = `/api/gallery/media/${name}`;
    if (!(await db.galleryItem.findUnique({ where: { url }, select: { id: true } }))) return new Response(null, { status: 404 });
    const { size } = await galleryMetadata(url);
    let start = 0;
    let end = size - 1;
    let status = 200;
    const range = request.headers.get("range");
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
      if (!match[1]) { const suffix = Number(match[2]); start = Math.max(0, size - suffix); }
      else { start = Number(match[1]); if (match[2]) end = Math.min(Number(match[2]), end); }
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
      status = 206;
    }
    const headers: Record<string, string> = {
      "Content-Type": file.type,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=60",
    };
    if (status === 206) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
    return new Response(Readable.toWeb(createReadStream(file.path, { start, end })) as ReadableStream, { status, headers });
  } catch {
    return new Response(null, { status: 404 });
  }
}
