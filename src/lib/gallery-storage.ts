import { randomUUID } from "node:crypto";
import { mkdir, open, stat, unlink } from "node:fs/promises";
import path from "node:path";

export const MAX_GALLERY_BYTES = 100 * 1024 * 1024;
const types = {
  "image/jpeg": { ext: "jpg", kind: "image" },
  "image/png": { ext: "png", kind: "image" },
  "image/webp": { ext: "webp", kind: "image" },
  "image/avif": { ext: "avif", kind: "image" },
  "video/mp4": { ext: "mp4", kind: "video" },
  "video/webm": { ext: "webm", kind: "video" },
} as const;
type MediaType = keyof typeof types;
const filePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|avif|mp4|webm)$/;
const root = () => path.resolve(process.env.GALLERY_STORAGE_DIR || path.join(process.cwd(), "gallery-media"));
export function galleryFile(name: string) {
  if (!filePattern.test(name)) throw new Error("Invalid media name");
  const extension = name.split(".").pop();
  const entry = Object.entries(types).find(([, value]) => value.ext === extension);
  if (!entry) throw new Error("Invalid media type");
  return { path: path.join(root(), name), type: entry[0], kind: entry[1].kind };
}
export function galleryNameFromUrl(url: string) {
  const match = /^\/api\/gallery\/media\/([^/?#]+)$/.exec(url);
  if (!match) throw new Error("Invalid gallery URL");
  galleryFile(match[1]);
  return match[1];
}
function validSignature(type: MediaType, b: Buffer) {
  if (type === "image/jpeg") return b.length >= 3 && b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (type === "image/png") return b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === "image/webp") return b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";
  if (type === "video/webm") return b.length >= 4 && b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (b.length < 12 || b.toString("ascii", 4, 8) !== "ftyp") return false;
  const brand = b.toString("ascii", 8, 12);
  return type === "image/avif" ? ["avif", "avis"].includes(brand) : type === "video/mp4" && !["avif", "avis"].includes(brand);
}
export async function saveGalleryFile(request: Request) {
  const type = request.headers.get("content-type")?.split(";")[0] as MediaType;
  if (!Object.hasOwn(types, type) || !request.body) throw new Error("Unsupported media type");
  const length = Number(request.headers.get("content-length"));
  if (length && (!Number.isSafeInteger(length) || length > MAX_GALLERY_BYTES)) throw new Error("File too large");
  await mkdir(root(), { recursive: true, mode: 0o700 });
  const name = `${randomUUID()}.${types[type].ext}`;
  const file = galleryFile(name);
  const handle = await open(file.path, "wx", 0o600);
  const reader = request.body.getReader();
  let size = 0;
  let prefix = Buffer.alloc(0);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_GALLERY_BYTES) throw new Error("File too large");
      if (prefix.length < 32) prefix = Buffer.concat([prefix, Buffer.from(value.subarray(0, 32 - prefix.length))]);
      await handle.writeFile(value);
    }
    if (!validSignature(type, prefix)) throw new Error("File content does not match its type");
    return { url: `/api/gallery/media/${name}` };
  } catch (error) {
    await unlink(file.path).catch(() => {});
    throw error;
  } finally {
    await handle.close();
    reader.releaseLock();
  }
}
export async function galleryMetadata(url: string) {
  const file = galleryFile(galleryNameFromUrl(url));
  const info = await stat(file.path);
  if (!info.isFile() || info.size < 1 || info.size > MAX_GALLERY_BYTES) throw new Error("Invalid gallery file");
  return { ...file, size: info.size };
}
export async function removeGalleryFile(url: string) {
  await unlink(galleryFile(galleryNameFromUrl(url)).path);
}
