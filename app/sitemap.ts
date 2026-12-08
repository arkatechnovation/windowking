import type { MetadataRoute } from "next";
import { seoAdminState } from "@/lib/seo-registry";
import { readSeoState } from "@/lib/seo-store";
import { seoOrigin } from "@/lib/seo-origin";

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [state, origin] = await Promise.all([readSeoState(false), seoOrigin()]);
  const { pages } = await seoAdminState(state);
  return [...new Set(pages.filter((page) => page.available && page.published).map((page) => page.path))].map((path) => ({ url: new URL(path, origin).href }));
}
