import "server-only";
import { headers } from "next/headers";

export async function seoOrigin() {
  const configured = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) {
    const url = new URL(configured);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("SITE_URL must be a valid HTTP or HTTPS website URL.");
    return url.origin;
  }
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") || "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0].trim() === "https" ? "https" : "http";
  return new URL(`${protocol}://${host}`).origin;
}
