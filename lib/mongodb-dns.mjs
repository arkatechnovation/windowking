import { setServers } from "node:dns/promises";

const configured = Symbol.for("windowking.mongodb.dnsConfigured");

// MongoDB SRV/TXT lookups use Node's default promise-based DNS resolver.
// Configure it once, before connecting, never while queries are in flight.
export function configureMongoDns() {
  if (globalThis[configured]) return;
  const servers = (process.env.DNS_SERVERS || "")
    .split(",")
    .map((server) => server.trim())
    .filter(Boolean);
  if (!servers.length) return;
  try {
    setServers(servers);
  } catch {
    throw new Error("DNS_SERVERS must contain comma-separated DNS server IP addresses.");
  }
  globalThis[configured] = true;
}
