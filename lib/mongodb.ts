import "server-only";
import { MongoClient } from "mongodb";
import { configureMongoDns } from "./mongodb-dns.mjs";

const globalMongo = globalThis as typeof globalThis & {
  adminMongo?: Promise<MongoClient>;
};

export async function adminDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured.");

  if (!globalMongo.adminMongo) {
    configureMongoDns();
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    globalMongo.adminMongo = client.connect().catch((error) => {
      globalMongo.adminMongo = undefined;
      throw error;
    });
  }

  const client = await globalMongo.adminMongo;
  return client.db(process.env.MONGODB_DB || "windowking");
}
