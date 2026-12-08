import { blogPosts } from "./blogs";

export type BlogEntry = { slug: string; title: string; publishedOn: string; excerpt: string; image: string; category: string; description: string; status: "draft" | "published"; readTime: string };
export type BlogSettings = { post: BlogEntry; revision: number };
export type BlogSummary = Pick<BlogEntry, "slug" | "title" | "excerpt" | "image" | "category" | "readTime"> & { date: string };
export const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
export const DEFAULT_BLOGS: BlogEntry[] = blogPosts.map((post) => ({
  slug: post.slug, title: post.title, publishedOn: new Date(`${post.date} 00:00:00 UTC`).toISOString().slice(0, 10), excerpt: post.excerpt, image: post.image, category: post.category, status: "published", readTime: post.readTime,
  description: `<p>${escapeHtml(post.content.intro)}</p>${post.content.sections.map((section) => `<h2>${escapeHtml(section.title)}</h2><p>${escapeHtml(section.body)}</p>`).join("")}`,
}));
export const blogSummary = (post: BlogEntry): BlogSummary => ({ slug: post.slug, title: post.title, excerpt: post.excerpt, image: post.image, category: post.category, readTime: post.readTime, date: new Date(`${post.publishedOn}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) });
export const DEFAULT_BLOG_SUMMARIES = DEFAULT_BLOGS.map(blogSummary);
export const slugifyBlog = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100).replace(/-$/g, "");
