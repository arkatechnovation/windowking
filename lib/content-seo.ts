import "server-only";
import { blogSettings } from "./blog-store";
import { publicCatalog } from "./catalog-store";
import { seoId } from "./seo-registry";
import { SITE_KEYWORDS, type SeoPage, type SeoState } from "./seo-shared";

export async function contentSeoPage(sourcePath: string): Promise<SeoPage | null> {
  if (!/^\/(?:blog\/[a-z0-9]+(?:-[a-z0-9]+)*|products\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?)$/.test(sourcePath)) return null;
  let title: string;
  let description: string;
  let group: string;
  let published = true;
  if (sourcePath.startsWith("/blog/")) {
    const post = (await blogSettings()).find((row) => row.post.slug === sourcePath.slice("/blog/".length))?.post;
    if (!post) return null;
    title = post.title; description = post.excerpt; group = "Blogs"; published = post.status === "published";
  } else {
    const [, , slug, productSlug] = sourcePath.split("/");
    const category = (await publicCatalog()).find((entry) => entry.slug === slug);
    if (!category) return null;
    const entry = productSlug ? category.products.find((product) => product.slug === productSlug) : category;
    if (!entry) return null;
    title = entry.title; description = entry.description; group = productSlug ? "Products" : "Product categories";
  }
  return { id: seoId(sourcePath), sourcePath, path: sourcePath, title, group, kind: "existing", metaTitle: `${title}${group === "Blogs" ? " | Window King Blog" : ""} | Window King`, metaDescription: description, metaKeywords: SITE_KEYWORDS, canonical: "", aliases: [], content: "", summary: "", published, override: false, available: published, saved: false };
}

export function mergeContentSeo(page: SeoPage, state: SeoState): SeoPage {
  const saved = state.pages.find((entry) => entry.id === page.id);
  return saved?.override ? { ...page, ...saved, title: page.title, published: page.published, available: page.available, saved: true } : { ...page, path: saved?.path || page.path, aliases: saved?.aliases || [] };
}
