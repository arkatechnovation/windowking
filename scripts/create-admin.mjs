import nextEnv from "@next/env";
import { MongoClient } from "mongodb";
import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { configureMongoDns } from "../lib/mongodb-dns.mjs";

nextEnv.loadEnvConfig(process.cwd());
const prompt = createInterface({ input: process.stdin, output: process.stdout });
let client;
try {
  if (!process.env.MONGODB_URI) throw new Error("Set MONGODB_URI in .env first.");
  configureMongoDns();
  const username = (await prompt.question("Admin username: ")).trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._@-]{2,119}$/.test(username)) throw new Error("Use a username of 3–120 letters, numbers, dots, underscores, @ or hyphens.");
  // Generate rather than echo a password typed at a terminal or stored in shell history.
  const password = randomBytes(18).toString("base64url");
  const salt = randomBytes(16).toString("hex");
  const passwordHash = `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
  client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || "windowking");
  await db.collection("admins").createIndex({ username: 1 }, { unique: true });
  await db.collection("admin_sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  if (await db.collection("admins").countDocuments({}, { limit: 1 })) throw new Error("An administrator already exists. This command does not overwrite accounts.");
  // A fixed id also prevents concurrent setup commands from creating two accounts.
  const { ObjectId } = await import("mongodb");
  await db.collection("admins").insertOne({ _id: new ObjectId("000000000000000000000001"), username, passwordHash, createdAt: new Date() });
  console.log(`\nAdmin created. Save these credentials securely:\nUsername: ${username}\nPassword: ${password}\n\nSign in at /admin. The password is stored only as a salted scrypt hash.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  prompt.close();
  await client?.close();
}
