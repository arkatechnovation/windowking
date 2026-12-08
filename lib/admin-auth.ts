import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { ObjectId } from "mongodb";
import { adminDatabase } from "./mongodb";

const deriveKey = promisify(scrypt);
const LOCK_MS = 15 * 60 * 1000;
const SESSION_MS = 8 * 60 * 60 * 1000;
const epoch = new Date(0);

type Admin = { _id: ObjectId; username: string; passwordHash: string };
type LoginLimit = { _id: string; failures: number; lockedUntil: Date };
type Session = { _id: string; adminId: ObjectId; expiresAt: Date; credentialHash?: string };

export function normalizeUsername(value: string) {
  return value.trim().toLowerCase();
}

async function collections() {
  const db = await adminDatabase();
  return {
    admins: db.collection<Admin>("admins"),
    limits: db.collection<LoginLimit>("admin_login_limits"),
    sessions: db.collection<Session>("admin_sessions"),
  };
}

export function retrySeconds(lockedUntil?: Date) {
  return Math.max(0, Math.ceil(((lockedUntil?.getTime() || 0) - Date.now()) / 1000));
}

export async function loginStatus() {
  const { limits } = await collections();
  const limit = await limits.findOne({ _id: "admin-login" });
  return { retryAfter: retrySeconds(limit?.lockedUntil) };
}

async function passwordMatches(password: string, hash?: string) {
  // Run the same slow hash for unknown users to avoid a username timing leak.
  const [scheme, salt, expected] = (hash || `scrypt:${"0".repeat(32)}:${"0".repeat(128)}`).split(":");
  if (scheme !== "scrypt" || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(expected)) return false;
  const actual = await deriveKey(password, salt, 64) as Buffer;
  return timingSafeEqual(actual, Buffer.from(expected, "hex")) && Boolean(hash);
}

export async function login(username: string, password: string) {
  const { admins, limits, sessions } = await collections();
  try {
    await limits.updateOne({ _id: "admin-login" }, {
      $setOnInsert: { failures: 0, lockedUntil: epoch },
    }, { upsert: true });
  } catch (error) {
    // Concurrent first requests can race on the unique _id.
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  const current = await limits.findOne({ _id: "admin-login" });
  if (retrySeconds(current?.lockedUntil)) return { ok: false as const, retryAfter: retrySeconds(current?.lockedUntil) };

  const admin = await admins.findOne({ username: normalizeUsername(username) });
  const valid = await passwordMatches(password, admin?.passwordHash);
  const now = new Date();

  if (!valid || !admin) {
    // Atomic pipeline: parallel requests cannot lose failures or extend an active lock.
    const limit = await limits.findOneAndUpdate({ _id: "admin-login" }, [
      { $set: { failures: { $cond: [
        { $gt: ["$lockedUntil", now] }, "$failures",
        { $cond: [{ $gt: ["$lockedUntil", epoch] }, 1, { $add: ["$failures", 1] }] },
      ] } } },
      { $set: { lockedUntil: { $cond: [
        { $gt: ["$lockedUntil", now] }, "$lockedUntil",
        { $cond: [{ $gte: ["$failures", 3] }, new Date(now.getTime() + LOCK_MS), epoch] },
      ] } } },
    ], { returnDocument: "after" });
    return { ok: false as const, retryAfter: retrySeconds(limit?.lockedUntil), remaining: Math.max(0, 3 - (limit?.failures || 0)) };
  }

  const unlocked = await limits.findOneAndUpdate({
    _id: "admin-login", lockedUntil: { $lte: now },
  }, { $set: { failures: 0, lockedUntil: epoch } }, { returnDocument: "after" });
  if (!unlocked) return { ok: false as const, ...(await loginStatus()) };

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(now.getTime() + SESSION_MS);
  await sessions.insertOne({ _id: hashToken(token), adminId: admin._id, expiresAt, credentialHash: hashToken(admin.passwordHash) });
  return { ok: true as const, token, username: admin.username, expiresAt: expiresAt.toISOString() };
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function requestToken(request: Request) {
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer ([a-f0-9]{64})$/.exec(header);
  return match?.[1] || null;
}

// Use this guard before returning data from every future admin API endpoint.
export async function readAdminSession(request: Request) {
  const token = requestToken(request);
  if (!token) return null;
  const { sessions, admins } = await collections();
  const session = await sessions.findOne({ _id: hashToken(token), expiresAt: { $gt: new Date() } });
  if (!session) return null;
  const admin = await admins.findOne({ _id: session.adminId });
  if (!admin || (session.credentialHash && session.credentialHash !== hashToken(admin.passwordHash))) return null;
  return { username: admin.username, expiresAt: session.expiresAt.toISOString() };
}

export async function changeAdminPassword(request: Request, currentPassword: string, newPassword: string) {
  const token = requestToken(request);
  if (!token) return { status: 401, message: "Please sign in to continue." };
  const { admins, sessions, limits } = await collections();
  const session = await sessions.findOne({ _id: hashToken(token), expiresAt: { $gt: new Date() } });
  const admin = session && await admins.findOne({ _id: session.adminId });
  if (!admin || (session?.credentialHash && session.credentialHash !== hashToken(admin.passwordHash))) {
    return { status: 401, message: "Please sign in to continue." };
  }

  // A persistent account-wide quota prevents guessing the current password with a stolen session.
  const now = new Date();
  const limit = await limits.findOneAndUpdate({ _id: `password-change:${admin._id}` }, [
    { $set: {
      failures: { $cond: [{ $gt: ["$lockedUntil", now] }, { $add: ["$failures", 1] }, 1] },
      lockedUntil: { $cond: [{ $gt: ["$lockedUntil", now] }, "$lockedUntil", new Date(now.getTime() + LOCK_MS)] },
    } },
  ], { upsert: true, returnDocument: "after" });
  if (limit && limit.failures > 5) {
    return { status: 429, message: "Too many password change attempts. Please try again later.", retryAfter: retrySeconds(limit.lockedUntil) };
  }
  if (!await passwordMatches(currentPassword, admin.passwordHash)) return { status: 400, message: "Current password is incorrect." };
  if (currentPassword === newPassword) return { status: 400, message: "Choose a different new password." };

  const salt = randomBytes(16).toString("hex");
  const key = await deriveKey(newPassword, salt, 64) as Buffer;
  const passwordHash = `scrypt:${salt}:${key.toString("hex")}`;
  const updated = await admins.updateOne({ _id: admin._id, passwordHash: admin.passwordHash }, { $set: { passwordHash } });
  if (!updated.modifiedCount) return { status: 409, message: "Your password has already changed. Please sign in again." };
  await sessions.deleteMany({ adminId: admin._id });
  return { status: 200, message: "Password changed. Sign in with your new password." };
}

export async function logout(request: Request) {
  const token = requestToken(request);
  if (token) {
    const { sessions } = await collections();
    await sessions.deleteOne({ _id: hashToken(token) });
  }
}
