import "server-only";
import { cache } from "react";
import { publicCatalog } from "./catalog-store";
import { publicProjectCategories } from "./projects-store";
import { publicBlogSummaries } from "./blog-store";
import { footerSettings } from "./footer-store";
import { DEFAULT_FOOTER } from "./footer-shared";

export const siteShellData = cache(async () => {
  const [catalog, projects, blogs, footer] = await Promise.all([publicCatalog(), publicProjectCategories(), publicBlogSummaries(), process.env.MONGODB_URI ? footerSettings().then((value) => value.content) : DEFAULT_FOOTER]);
  return { catalog, projects, blogs, footer };
});
export type SiteShellData = Awaited<ReturnType<typeof siteShellData>>;
