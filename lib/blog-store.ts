import "server-only";
import { cache } from "react";
import { ObjectId } from "mongodb";
import { adminDatabase } from "./mongodb";
import { DEFAULT_BLOGS, blogSummary, type BlogEntry, type BlogSettings } from "./blog-shared";
import { sanitizeBlogHtml } from "./blog-content";
import { assertSeoPathsAvailable } from "./seo-store";

type BlogRecord = { _id: string; post: BlogEntry; revision: number; createdAt: Date; updatedAt: Date; updatedBy: string; deleted?: boolean; seoToken?: string };
export class BlogImageMissingError extends Error {}

export async function blogSettings(): Promise<BlogSettings[]> {
  const db = await adminDatabase();
  const rows = await db.collection<BlogRecord>("blog_posts").find().sort({ createdAt: -1, _id: 1 }).toArray();
  const overrides = new Map(rows.map((row) => [row._id, row]));
  const defaults = DEFAULT_BLOGS.flatMap((post) => {
    const row = overrides.get(post.slug);
    return row?.deleted ? [] : [{ post: row?.post || post, revision: row?.revision || 0 }];
  });
  return [...defaults, ...rows.filter((row) => !row.deleted && !DEFAULT_BLOGS.some((post) => post.slug === row._id)).map((row) => ({ post: row.post, revision: row.revision }))];
}

export const publicBlogPosts = cache(async () => {
  const rows = process.env.MONGODB_URI ? await blogSettings() : DEFAULT_BLOGS.map((post) => ({ post, revision: 0 }));
  return rows.map(({ post }) => post).filter((post) => post.status === "published").sort((a, b) => b.publishedOn.localeCompare(a.publishedOn)).map((post) => ({ ...post, description: sanitizeBlogHtml(post.description) }));
});
export const publicBlogPost = cache(async (slug: string) => {
  const row = process.env.MONGODB_URI ? await (await adminDatabase()).collection<BlogRecord>("blog_posts").findOne({ _id: slug }) : null;
  const post = row?.post || DEFAULT_BLOGS.find((post) => post.slug === slug);
  if (row?.deleted || post?.status !== "published") return undefined;
  return { ...post, description: sanitizeBlogHtml(post.description) };
});

export const publicBlogSummaries = cache(async () => {
  if (!process.env.MONGODB_URI) return DEFAULT_BLOGS.filter((post) => post.status === "published").map(blogSummary);
  const db = await adminDatabase();
  const rows = await db.collection<BlogRecord>("blog_posts").find({}, { projection: { "post.description": 0 } }).toArray();
  const saved = new Map(rows.map((row) => [row._id, row]));
  const defaults = DEFAULT_BLOGS.flatMap((post) => saved.has(post.slug) ? [] : [post]);
  return [...defaults, ...rows.filter((row) => !row.deleted).map((row) => row.post)].filter((post) => post.status === "published").sort((a, b) => b.publishedOn.localeCompare(a.publishedOn)).map(blogSummary);
});

export async function checkImages(post: BlogEntry) {
  const ids = new Set([...post.description.matchAll(/src="\/api\/blogs\/images\/([a-f0-9]{24})"/g)].map((match) => match[1]));
  if (post.image.startsWith("/api/blogs/images/")) ids.add(post.image.split("/").pop()!);
  if (!ids.size) return;
  const db = await adminDatabase();
  if (await db.collection("blog_images").countDocuments({ _id: { $in: [...ids].map((id) => new ObjectId(id)) } }) !== ids.size) throw new BlogImageMissingError("A blog image is missing. Upload it again before saving.");
}

export async function createBlog(post: BlogEntry, username: string, seoToken?: string): Promise<BlogSettings | null> {
  await assertSeoPathsAvailable([`/blog/${post.slug}`]);
  await checkImages(post);
  const db = await adminDatabase();
  const now = new Date();
  try {
    const restored = await db.collection<BlogRecord>("blog_posts").findOneAndUpdate({ _id: post.slug, deleted: true }, { $set: { post, deleted: false, updatedAt: now, updatedBy: username, ...(seoToken ? { seoToken } : {}) }, $inc: { revision: 1 } }, { returnDocument: "after" });
    if (restored) return { post: restored.post, revision: restored.revision };
    if (DEFAULT_BLOGS.some((entry) => entry.slug === post.slug)) return null;
    await db.collection<BlogRecord>("blog_posts").insertOne({ _id: post.slug, post, revision: 1, createdAt: now, updatedAt: now, updatedBy: username, ...(seoToken ? { seoToken } : {}) });
    return { post, revision: 1 };
  } catch (error) { if ((error as { code?: number }).code === 11000) return null; throw error; }
}

export async function saveBlog(post: BlogEntry, revision: number, username: string, seoToken?: string): Promise<BlogSettings | null> {
  await assertSeoPathsAvailable([`/blog/${post.slug}`]);
  await checkImages(post);
  const db = await adminDatabase();
  try {
    const saved = await db.collection<BlogRecord>("blog_posts").findOneAndUpdate({ _id: post.slug, revision, deleted: { $ne: true } }, { $set: { post, updatedAt: new Date(), updatedBy: username, ...(seoToken ? { seoToken } : {}) }, $setOnInsert: { createdAt: new Date() }, $inc: { revision: 1 } }, { upsert: revision === 0 && DEFAULT_BLOGS.some((entry) => entry.slug === post.slug), returnDocument: "after" });
    return saved ? { post: saved.post, revision: saved.revision } : null;
  } catch (error) { if ((error as { code?: number }).code === 11000) return null; throw error; }
}

export async function deleteBlog(slug: string, revision: number, username: string) {
  const db = await adminDatabase();
  const original = DEFAULT_BLOGS.find((post) => post.slug === slug);
  try {
    const deleted = await db.collection<BlogRecord>("blog_posts").findOneAndUpdate({ _id: slug, revision, deleted: { $ne: true } }, { $set: { deleted: true, updatedAt: new Date(), updatedBy: username }, $setOnInsert: { ...(original ? { post: original } : {}), createdAt: new Date() }, $inc: { revision: 1 } }, { upsert: revision === 0 && Boolean(original), returnDocument: "after" });
    return Boolean(deleted);
  } catch (error) { if ((error as { code?: number }).code === 11000) return false; throw error; }
}
