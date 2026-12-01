import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { galleryFile, galleryMetadata, removeGalleryFile, saveGalleryFile } from "../src/lib/gallery-storage";

test("gallery storage accepts valid media and rejects forged paths and signatures", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "gallery-test-"));
  const previous = process.env.GALLERY_STORAGE_DIR;
  process.env.GALLERY_STORAGE_DIR = dir;
  try {
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
    const result = await saveGalleryFile(new Request("http://localhost", { method: "POST", headers: { "content-type": "image/png" }, body: png }));
    const metadata = await galleryMetadata(result.url);
    assert.equal(metadata.kind, "image");
    assert.deepEqual(await readFile(metadata.path), png);
    assert.throws(() => galleryFile("../../secret.png"));
    await assert.rejects(saveGalleryFile(new Request("http://localhost", { method: "POST", headers: { "content-type": "image/png" }, body: "not an image" })));
    await assert.rejects(saveGalleryFile(new Request("http://localhost", { method: "POST", headers: { "content-type": "image/png", "content-length": String(100 * 1024 * 1024 + 1) }, body: png })));
    await removeGalleryFile(result.url);
    await assert.rejects(galleryMetadata(result.url));
  } finally {
    if (previous === undefined) delete process.env.GALLERY_STORAGE_DIR; else process.env.GALLERY_STORAGE_DIR = previous;
    await rm(dir, { recursive: true, force: true });
  }
});
