import type { MetadataRoute } from "next";
import { seoOrigin } from "@/lib/seo-origin";

export const dynamic = "force-dynamic";
export default async function robots(): Promise<MetadataRoute.Robots> {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/seo-content"] }, sitemap: `${await seoOrigin()}/sitemap.xml` };
}
