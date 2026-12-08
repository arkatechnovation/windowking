import "server-only";
import sharp from "sharp";
import { Binary, ObjectId } from "mongodb";
import { adminDatabase } from "./mongodb";

type ProjectImage = { _id: ObjectId; data: Binary; createdAt: Date; createdBy: string };
export class ProjectImageError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export async function uploadImageAsset(request: Request, username: string, options = { collection: "project_images", path: "/api/projects/images" }) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() || "")) throw new ProjectImageError("Choose a PNG, JPG, or WebP image.");
  const reader = request.body?.getReader();
  if (!reader) throw new ProjectImageError("Choose an image to upload.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 5 * 1024 * 1024) { await reader.cancel(); throw new ProjectImageError("Choose an image up to 5 MB.", 413); }
    chunks.push(value);
  }
  const source = Buffer.concat(chunks);
  const png = source.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = source[0] === 255 && source[1] === 216 && source[2] === 255;
  const webp = source.toString("ascii", 0, 4) === "RIFF" && source.toString("ascii", 8, 12) === "WEBP";
  if (!png && !jpeg && !webp) throw new ProjectImageError("The file is not a valid PNG, JPG, or WebP image.");
  let data: Buffer;
  try {
    const image = sharp(source, { limitInputPixels: 24_000_000, animated: false });
    const metadata = await image.metadata();
    if (!["png", "jpeg", "webp"].includes(metadata.format || "") || (metadata.pages || 1) > 1) throw new Error("Unsupported image");
    data = await image.rotate().resize({ width: 2560, height: 1920, fit: "inside", withoutEnlargement: true }).webp({ quality: 90 }).toBuffer();
    if (data.length > 5 * 1024 * 1024) throw new Error("Processed file too large");
  } catch { throw new ProjectImageError("Use a valid, non-animated image up to 24 megapixels."); }
  const db = await adminDatabase();
  const id = new ObjectId();
  await db.collection<ProjectImage>(options.collection).insertOne({ _id: id, data: new Binary(data), createdAt: new Date(), createdBy: username });
  return { imageUrl: `${options.path}/${id.toHexString()}` };
}

export async function readImageAsset(id: string, collection = "project_images") {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const db = await adminDatabase();
  const image = await db.collection<ProjectImage>(collection).findOne({ _id: new ObjectId(id) });
  return image ? Uint8Array.from(image.data.value()) : null;
}

export const uploadProjectImage = (request: Request, username: string) => uploadImageAsset(request, username);
export const readProjectImage = (id: string) => readImageAsset(id);
