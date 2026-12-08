import "server-only";
import { randomBytes } from "node:crypto";
import { adminDatabase } from "./mongodb";
import type { SeoRecord, SeoState } from "./seo-shared";
import { DEFAULT_BLOGS } from "./blog-shared";

type SeoDocument = { _id: string; pages: SeoRecord[]; revision: number; updatedAt: Date; updatedBy: string; routingKey?: string };
export class SeoConflictError extends Error {}

export async function readSeoState(content = true): Promise<SeoState & { routingKey?: string }> {
  if (!process.env.MONGODB_URI) return { pages: [], revision: 0 };
  const db = await adminDatabase();
  const saved = await db.collection<SeoDocument>("site_seo").findOne({ _id: "seo" }, content ? {} : { projection: { "pages.content": 0 } });
  if (saved && !saved.routingKey) {
    const seeded = await db.collection<SeoDocument>("site_seo").findOneAndUpdate({ _id: "seo", routingKey: { $exists: false } }, { $set: { routingKey: randomBytes(32).toString("hex") } }, { returnDocument: "after", projection: { routingKey: 1 } });
    saved.routingKey = seeded?.routingKey || (await db.collection<SeoDocument>("site_seo").findOne({ _id: "seo" }, { projection: { routingKey: 1 } }))?.routingKey;
  }
  if (saved && !content) {
    const blogPages = saved.pages.filter((page) => page.kind === "existing" && page.sourcePath.startsWith("/blog/"));
    if (blogPages.length) {
      const slugs = blogPages.map((page) => page.sourcePath.slice("/blog/".length));
      const posts = await db.collection<{ _id: string; post?: { status: string }; deleted?: boolean; seoToken?: string }>("blog_posts").find({ _id: { $in: slugs } }, { projection: { "post.status": 1, deleted: 1, seoToken: 1 } }).toArray();
      const status = new Map(posts.map((post) => [post._id, !post.deleted && post.post?.status === "published"]));
      saved.pages = saved.pages.flatMap((storedPage) => {
        if (storedPage.kind !== "existing" || !storedPage.sourcePath.startsWith("/blog/")) return [storedPage];
        const postToken = posts.find((post) => post._id === storedPage.sourcePath.slice("/blog/".length))?.seoToken;
        const page = storedPage.activation && storedPage.activation.token !== postToken ? storedPage.activation.previous : storedPage;
        if (!page) return [];
        const slug = page.sourcePath.slice("/blog/".length);
        const published = status.has(slug) ? status.get(slug) : DEFAULT_BLOGS.some((post) => post.slug === slug);
        return [{ ...page, published: page.published && published }];
      });
    }
  }
  return saved ? { pages: saved.pages, revision: saved.revision, routingKey: saved.routingKey } : { pages: [], revision: 0 };
}

export async function writeSeoState(pages: SeoRecord[], revision: number, username: string): Promise<SeoState | null> {
  if (Buffer.byteLength(JSON.stringify(pages), "utf8") > 8_000_000) throw new Error("SEO page content exceeds the storage limit. Shorten existing page content before adding more.");
  const db = await adminDatabase();
  const previous = await db.collection<SeoDocument>("site_seo").findOne({ _id: "seo" }, { projection: { routingKey: 1 } });
  const routingKey = previous?.routingKey || randomBytes(32).toString("hex");
  try {
    const saved = await db.collection<SeoDocument>("site_seo").findOneAndUpdate({ _id: "seo", revision }, { $set: { pages, routingKey, updatedAt: new Date(), updatedBy: username }, $inc: { revision: 1 } }, { upsert: revision === 0, returnDocument: "after" });
    return saved ? { pages: saved.pages, revision: saved.revision } : null;
  } catch (error) { if ((error as { code?: number }).code === 11000) return null; throw error; }
}

export async function assertSeoPathsAvailable(paths: string[]) {
  const { pages } = await readSeoState();
  for (const path of paths) {
    const owner = pages.find((page) => [page.path, ...page.aliases, ...(page.kind === "existing" ? [page.sourcePath] : [])].includes(path));
    if (owner && owner.sourcePath !== path) throw new SeoConflictError(`The URL ${path} is reserved by an SEO page or redirect. Choose another slug.`);
  }
}
