import sharp from "sharp";

export const MAX_IMAGE_BYTES = 100_000;

// Always encode before storage. Resize only if quality adjustments alone cannot
// meet the byte budget; never crop, enlarge, or flatten transparent pixels.
export async function compressWebp(source, { width = 2560, height = 1920, limitInputPixels = 24_000_000, losslessFirst = false, maxBytes = MAX_IMAGE_BYTES } = {}) {
  const input = sharp(source, { limitInputPixels, animated: false });
  const metadata = await input.metadata();
  if (!["jpeg", "png", "webp", "avif"].includes(metadata.format) || !metadata.width || !metadata.height || (metadata.pages || 1) > 1) throw new Error("Use a valid, non-animated image.");
  let image = await input.rotate().resize({ width, height, fit: "inside", withoutEnlargement: true }).toBuffer();
  if (losslessFirst) {
    const lossless = await sharp(image).webp({ lossless: true, effort: 5 }).toBuffer();
    if (lossless.length <= maxBytes) return lossless;
  }
  for (let attempt = 0; attempt < 12; attempt++) {
    let smallest;
    for (const quality of [85, 72, 58]) {
      const candidate = await sharp(image).webp({ quality, alphaQuality: 90, effort: 5 }).toBuffer();
      if (candidate.length <= maxBytes) return candidate;
      smallest = candidate;
    }
    const size = await sharp(image).metadata();
    const scale = Math.min(0.8, Math.sqrt(maxBytes / smallest.length) * 0.92);
    image = await sharp(image).resize({ width: Math.max(1, Math.floor(size.width * scale)), height: Math.max(1, Math.floor(size.height * scale)), fit: "inside", withoutEnlargement: true }).toBuffer();
  }
  throw new Error("Unable to compress this image below 100 KB. Choose another image.");
}
