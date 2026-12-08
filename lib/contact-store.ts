import "server-only";
import { createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import { adminDatabase } from "./mongodb";
import { DEFAULT_CONTACT_MAP, normalizeMapUrl, type EnquiryInput } from "./contact-shared";

type Enquiry = EnquiryInput & { _id: ObjectId; createdAt: Date };
type MapSetting = { _id: string; mapUrl: string; updatedAt: Date; updatedBy: string };
type RateLimit = { _id: string; count: number; expiresAt: Date };

const globals = globalThis as typeof globalThis & { contactIndexes?: Promise<void> };

async function collections() {
  const db = await adminDatabase();
  if (!globals.contactIndexes) {
    globals.contactIndexes = Promise.all([
      db.collection("contact_enquiries").createIndex({ createdAt: -1, _id: -1 }),
      db.collection("contact_rate_limits").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ]).then(() => undefined).catch((error) => { globals.contactIndexes = undefined; throw error; });
  }
  await globals.contactIndexes;
  return {
    enquiries: db.collection<Enquiry>("contact_enquiries"),
    settings: db.collection<MapSetting>("contact_settings"),
    limits: db.collection<RateLimit>("contact_rate_limits"),
  };
}

export async function saveEnquiry(input: EnquiryInput, request: Request) {
  const { enquiries, limits } = await collections();
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  // The deployment's reverse proxy must overwrite client-supplied IP headers.
  const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const bucket = Math.floor(now / windowMs);
  const key = createHash("sha256").update(`${ip}:${bucket}`).digest("hex");
  let limit;
  try {
    limit = await limits.findOneAndUpdate({ _id: key }, {
      $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) },
    }, { upsert: true, returnDocument: "after" });
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    limit = await limits.findOneAndUpdate({ _id: key }, { $inc: { count: 1 } }, { returnDocument: "after" });
  }
  if (!limit || limit.count > 5) return { ok: false as const, retryAfter: Math.ceil(((bucket + 1) * windowMs - now) / 1000) };
  await enquiries.insertOne({ ...input, _id: new ObjectId(), createdAt: new Date() });
  return { ok: true as const };
}

export async function listEnquiries(page: number) {
  const { enquiries } = await collections();
  const pageSize = 20;
  const total = await enquiries.countDocuments();
  const currentPage = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
  const rows = await enquiries.find({}, { projection: { name: 1, phone: 1, requirement: 1, message: 1, createdAt: 1 } })
    .sort({ createdAt: -1, _id: -1 }).skip((currentPage - 1) * pageSize).limit(pageSize).toArray();
  return {
    enquiries: rows.map(({ _id, createdAt, ...entry }) => ({ ...entry, id: _id.toHexString(), createdAt: createdAt.toISOString() })),
    total, page: currentPage, pageSize,
  };
}

export async function contactMap() {
  const { settings } = await collections();
  const setting = await settings.findOne({ _id: "google-map" });
  return setting ? normalizeMapUrl(setting.mapUrl) : DEFAULT_CONTACT_MAP;
}

export async function updateContactMap(mapUrl: string, username: string) {
  const normalized = normalizeMapUrl(mapUrl);
  const { settings } = await collections();
  await settings.updateOne({ _id: "google-map" }, {
    $set: { mapUrl: normalized.mapUrl, updatedAt: new Date(), updatedBy: username },
  }, { upsert: true });
  return normalized;
}
