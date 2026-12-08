import "server-only";
import sharp from "sharp";
import { Binary, ObjectId } from "mongodb";
import { adminDatabase } from "./mongodb";

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const allowedTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
type LogoImage = { _id: ObjectId; data: Binary; contentType: string; createdAt: Date; createdBy: string };

export class LogoUploadError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export async function storeFooterLogo(request: Request, username: string) {
  if (!allowedTypes.has(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() || "")) throw new LogoUploadError("Choose a PNG, JPG, or WebP image.");
  const reader = request.body?.getReader();
  if (!reader) throw new LogoUploadError("Choose an image to upload.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_LOGO_BYTES) { await reader.cancel(); throw new LogoUploadError("Choose an image smaller than 2 MB.", 413); }
    chunks.push(value);
  }
  if (!size) throw new LogoUploadError("The selected file is empty.");
  const source = Buffer.concat(chunks);
  const isPng = source.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = source[0] === 255 && source[1] === 216 && source[2] === 255;
  const isWebp = source.toString("ascii", 0, 4) === "RIFF" && source.toString("ascii", 8, 12) === "WEBP";
  if (!isPng && !isJpeg && !isWebp) throw new LogoUploadError("The file is not a valid PNG, JPG, or WebP image.");

  let data: Buffer;
  try {
    const image = sharp(source, { limitInputPixels: 16_000_000, animated: false });
    const metadata = await image.metadata();
    if (!metadata.format || !["png", "jpeg", "webp"].includes(metadata.format) || !metadata.width || !metadata.height || (metadata.pages || 1) > 1) throw new Error("Unsupported image");
    // Re-encode pixels, remove metadata, preserve transparency, and limit dimensions.
    data = await image.rotate().resize({ width: 1600, height: 800, fit: "inside", withoutEnlargement: true }).webp({ lossless: true }).toBuffer();
    if (data.length > 5 * 1024 * 1024) throw new Error("Processed image too large");
  } catch {
    throw new LogoUploadError("This image could not be processed. Use a valid, non-animated PNG, JPG, or WebP image up to 16 megapixels.");
  }

  const db = await adminDatabase();
  const id = new ObjectId();
  await db.collection<LogoImage>("footer_images").insertOne({ _id: id, data: new Binary(data), contentType: "image/webp", createdAt: new Date(), createdBy: username });
  return { logoUrl: `/api/footer/logo/${id.toHexString()}` };
}

export async function footerLogo(id: string) {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const db = await adminDatabase();
  const image = await db.collection<LogoImage>("footer_images").findOne({ _id: new ObjectId(id) });
  return image ? { data: Uint8Array.from(image.data.value()), contentType: image.contentType } : null;
}
