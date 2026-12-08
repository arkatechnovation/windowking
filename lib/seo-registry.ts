import "server-only";
import { createHash } from "node:crypto";
import { standalonePages } from "./page-content";
import { publicCatalog } from "./catalog-store";
import { publicProjectCategories } from "./projects-store";
import { publicBlogPosts } from "./blog-store";
import { readSeoState, SeoConflictError } from "./seo-store";
import { ABOUT_DESCRIPTION, ABOUT_TITLE, SITE_DESCRIPTION, SITE_KEYWORDS, SITE_TITLE, type SeoAdminState, type SeoPage, type SeoRecord, type SeoState } from "./seo-shared";

export function seoId(sourcePath: string) { return `existing-${createHash("sha256").update(sourcePath).digest("hex").slice(0, 32)}`; }

export async function nativeSeoPages(): Promise<SeoPage[]> {
  const pages: SeoPage[] = [];
  function add(path: string, title: string, group: string, metaTitle = SITE_TITLE, metaDescription = SITE_DESCRIPTION, canonical = "") {
    pages.push({ id: seoId(path), kind: "existing", sourcePath: path, path, title, group, metaTitle, metaDescription, metaKeywords: SITE_KEYWORDS, canonical, content: "", summary: "", published: true, override: false, aliases: [], available: true, saved: false });
  }
  add("/", "Home", "Main pages");
  for (const [path, title] of [["/about", "About"], ["/about/profile", "Company Profile"], ["/about/factsheet", "Corporate Factsheet"], ["/about/infrastructure", "Infrastructure & Machinery"], ["/about/team", "Team of Experts"], ["/about/mentor", "Our Mentor"]]) add(path, title, "About", `${ABOUT_TITLE} | Window King`, ABOUT_DESCRIPTION, "https://windowking.in/about");
  add("/contact", "Contact", "Main pages");
  add("/virtual-tour", "Virtual Tour", "Main pages");
  add("/products", "Products", "Main pages", "Products | Window King", "Explore Window King product categories and window and door systems.");
  add("/projects", "Projects", "Main pages", "Projects | Window King", "Explore Window King residential, commercial, gallery, and completed projects.");
  add("/blog", "Blogs", "Main pages", "Blogs | Window King | Window King", "Read Window King blogs about uPVC windows, aluminium doors, modern designs, natural light, and home comfort.");
  add("/terms", "Terms and Conditions", "Legal", "Terms And Conditions | Window King", "Read Window King's website terms and conditions for use of services, quotations, orders, warranties, and support.");
  add("/privacy-policy", "Privacy Policy", "Legal", "Privacy Policy | Window King", "Read Window King's privacy policy for information about data collection, use, protection, and customer rights.");
  for (const [slug, page] of Object.entries(standalonePages)) add(`/${slug}`, page.title, "Information pages", `${page.title} | Window King`, page.description);
  const [catalog, projects, blogs] = await Promise.all([publicCatalog(), publicProjectCategories(), publicBlogPosts()]);
  for (const category of catalog) {
    add(`/products/${category.slug}`, category.title, "Product categories", `${category.title} | Window King`, category.description);
    for (const product of category.products) add(`/products/${category.slug}/${product.slug}`, product.title, "Products", `${product.title} | Window King`, product.description);
  }
  for (const project of projects) add(`/projects/${project.slug}`, project.title, "Projects", `${project.title} | Window King`, project.description);
  for (const post of blogs) add(`/blog/${post.slug}`, post.title, "Blogs", `${post.title} | Window King Blog | Window King`, post.excerpt);
  return pages;
}

export async function seoAdminState(state?: SeoState): Promise<SeoAdminState> {
  const [native, saved] = await Promise.all([nativeSeoPages(), state ? Promise.resolve(state) : readSeoState()]);
  const records = new Map(saved.pages.map((page) => [page.id, page]));
  const merged = native.map((page) => {
    const record = records.get(page.id);
    if (!record) return page;
    return record.override ? { ...page, ...record, title: page.title, saved: true } : { ...page, path: record.path, aliases: record.aliases };
  });
  const extras: SeoPage[] = saved.pages.filter((record) => !native.some((page) => page.id === record.id)).map((record) => ({ ...record, group: record.kind === "custom" ? "SEO pages" : "Unavailable pages", available: record.kind === "custom", saved: true }));
  return { pages: [...merged, ...extras], revision: saved.revision };
}

export function assertSeoRouting(pages: SeoRecord[], native: SeoPage[]) {
  const owners = new Map(native.map((page) => [page.sourcePath, page.id]));
  for (const page of pages) {
    for (const path of new Set([page.path, ...page.aliases, ...(page.kind === "existing" ? [page.sourcePath] : [])])) {
      const owner = owners.get(path);
      if (owner && owner !== page.id) throw new SeoConflictError(`The URL ${path} already belongs to another page or redirect.`);
      owners.set(path, page.id);
    }
  }
}
