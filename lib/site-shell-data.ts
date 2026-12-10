import "server-only";
import { cache } from "react";
import { publicCatalog } from "./catalog-store";
import { publicProjectCategories } from "./projects-store";
import { publicBlogSummaries } from "./blog-store";
import { footerSettings } from "./footer-store";
import { DEFAULT_FOOTER } from "./footer-shared";
import { publicNavbarItems } from "./navbar-store";

export const siteShellData = cache(async () => {
  const [catalog, projects, blogs, footer, navbar] = await Promise.all([publicCatalog(), publicProjectCategories(), publicBlogSummaries(), process.env.MONGODB_URI ? footerSettings().then((value) => value.content) : DEFAULT_FOOTER, publicNavbarItems()]);
  return { catalog, projects, blogs, footer, navbar };
});
export type SiteShellData = Awaited<ReturnType<typeof siteShellData>>;
