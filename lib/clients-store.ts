import "server-only";
import { ObjectId } from "mongodb";
import { adminDatabase } from "./mongodb";
import { DEFAULT_CLIENTS, type Client, type ClientSettings } from "./clients-shared";

type ClientRecord = { _id: string; clients: Client[]; revision: number; updatedAt: Date; updatedBy: string };

export async function clientSettings(): Promise<ClientSettings> {
  const db = await adminDatabase();
  const saved = await db.collection<ClientRecord>("site_clients").findOne({ _id: "clients" });
  return saved ? { clients: saved.clients, revision: saved.revision } : { clients: DEFAULT_CLIENTS, revision: 0 };
}

export async function saveClients(clients: Client[], revision: number, username: string): Promise<ClientSettings | null> {
  const db = await adminDatabase();
  const ids = [...new Set(clients.flatMap((client) => client.logo.startsWith("/api/clients/logos/") ? [client.logo.split("/").pop()!] : []))];
  if (ids.length && await db.collection("client_logos").countDocuments({ _id: { $in: ids.map((id) => new ObjectId(id)) } }) !== ids.length) throw new Error("A client logo is missing. Please upload it again.");
  try {
    const saved = await db.collection<ClientRecord>("site_clients").findOneAndUpdate({ _id: "clients", revision }, {
      $set: { clients, updatedAt: new Date(), updatedBy: username }, $inc: { revision: 1 },
    }, { upsert: revision === 0, returnDocument: "after" });
    return saved ? { clients: saved.clients, revision: saved.revision } : null;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}
