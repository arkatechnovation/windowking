import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { compressWebp, MAX_IMAGE_BYTES } from "../lib/image-compression.mjs";

test("noisy photos become real WebP files within the strict 100 KB storage budget", async () => {
  const source = await sharp(randomBytes(1800 * 1000 * 3), { raw: { width: 1800, height: 1000, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
  assert.ok(source.length > MAX_IMAGE_BYTES);
  const compressed = await compressWebp(source);
  assert.ok(compressed.length <= 100_000);
  const metadata = await sharp(compressed).metadata();
  assert.equal(metadata.format, "webp");
  assert.ok(metadata.width <= 1800 && metadata.height <= 1000);
  assert.ok(Math.abs(metadata.width / metadata.height - 1.8) < 0.01, "Compression must preserve aspect ratio");
});

test("transparent logos retain their dimensions and alpha channel", async () => {
  const source = await sharp({ create: { width: 80, height: 40, channels: 4, background: { r: 80, g: 50, b: 170, alpha: 0.5 } } }).png().toBuffer();
  const compressed = await compressWebp(source, { width: 1600, height: 800, losslessFirst: true });
  const metadata = await sharp(compressed).metadata();
  assert.equal(metadata.width, 80); assert.equal(metadata.height, 40);
  assert.equal(metadata.hasAlpha, true); assert.ok(compressed.length <= MAX_IMAGE_BYTES);
  assert.deepEqual(await sharp(source).raw().toBuffer(), await sharp(compressed).raw().toBuffer());
});

test("invalid and oversized pixel inputs cannot enter the compression pipeline", async () => {
  await assert.rejects(compressWebp(Buffer.from("not an image")));
  const source = await sharp({ create: { width: 100, height: 100, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(compressWebp(source, { limitInputPixels: 5000 }));
});

test("every generated original and responsive image is a decodable WebP asset", async () => {
  const manifest = JSON.parse(await readFile("lib/generated/image-assets.json", "utf8"));
  assert.ok(Object.keys(manifest).length >= 24);
  for (const asset of Object.values(manifest)) {
    const data = await readFile(`public${asset.src}`);
    const metadata = await sharp(data).metadata();
    assert.equal(metadata.format, "webp", asset.src);
    assert.equal(metadata.width, asset.width); assert.equal(metadata.height, asset.height);
    assert.ok(data.length <= (asset.src.startsWith("/panoramas/") ? 300_000 : MAX_IMAGE_BYTES), asset.src);
    for (const variant of asset.variants || []) {
      assert.ok((await readFile(`public${variant.src}`)).length <= MAX_IMAGE_BYTES, variant.src);
      const metadata = await sharp(`public${variant.src}`).metadata();
      assert.equal(metadata.format, "webp"); assert.equal(metadata.width, variant.width);
    }
  }
});
