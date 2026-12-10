import "server-only";
import { SITE_ORIGIN, canonicalSeoUrl } from "./canonical-url";

export async function seoOrigin() {
  const configured = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) {
    const url = new URL(configured);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("SITE_URL must be a valid HTTP or HTTPS website URL.");
    return new URL(canonicalSeoUrl(url.href)).origin;
  }
  return SITE_ORIGIN;
}
