import "server-only";
import { randomUUID } from "node:crypto";
import { adminDatabase } from "./mongodb";
import { blogSettings, checkImages, createBlog, saveBlog } from "./blog-store";
import { readSeoState, writeSeoState, SeoConflictError } from "./seo-store";
import { assertSeoRouting, nativeSeoPages, seoId } from "./seo-registry";
import { seoOrigin } from "./seo-origin";
import { SITE_KEYWORDS, type SeoFields, type SeoRecord } from "./seo-shared";
import type { BlogEntry } from "./blog-shared";

async function effectiveRecord(record: SeoRecord | undefined) {
  if (!record?.activation) return record;
  const db = await adminDatabase();
  const blog = await db.collection<{ _id: string; seoToken?: string }>("blog_posts").findOne({ _id: record.sourcePath.slice(6) }, { projection: { seoToken: 1 } });
  return blog?.seoToken === record.activation.token ? record : record.activation.previous || undefined;
}

function fieldsFor(post: BlogEntry, record: SeoRecord | undefined, origin: string): SeoFields {
  const path = record?.path || `/blog/${post.slug}`;
  return { path, canonical: record?.canonical || new URL(path, origin).toString(), metaTitle: record?.override ? record.metaTitle : `${post.title} | Window King Blog | Window King`, metaDescription: record?.override ? record.metaDescription : post.excerpt, metaKeywords: record?.override ? record.metaKeywords : SITE_KEYWORDS };
}

export async function blogEditorData() {
  const [posts, state, origin] = await Promise.all([blogSettings(), readSeoState(), seoOrigin()]);
  const seoBySlug = Object.fromEntries(await Promise.all(posts.map(async ({ post }) => [post.slug, fieldsFor(post, await effectiveRecord(state.pages.find((page) => page.id === seoId(`/blog/${post.slug}`))), origin)])));
  return { posts, seoRevision: state.revision, seoBySlug, origin };
}

// Stage the SEO first, then activate it with the same atomic write as the blog.
// Readers keep using the previous SEO until that blog write succeeds.
export async function saveBlogWithSeo(post: BlogEntry, revision: number | null, fields: SeoFields, seoRevision: number, username: string) {
  const [rows, state] = await Promise.all([blogSettings(), readSeoState()]);
  const existing = rows.find((row) => row.post.slug === post.slug);
  if (revision === null ? Boolean(existing) : !existing || existing.revision !== revision) throw new SeoConflictError("This blog changed or its slug is already in use. Reload saved blogs before saving again.");
  if (state.revision !== seoRevision) throw new SeoConflictError("SEO settings changed in another tab. Reload saved blogs before saving again.");
  await checkImages(post);
  const sourcePath = `/blog/${post.slug}`;
  const id = seoId(sourcePath);
  const storedPrevious = state.pages.find((page) => page.id === id);
  const effective = await effectiveRecord(storedPrevious);
  const previous = effective ? { ...effective } : null;
  if (previous) delete previous.activation;
  const token = randomUUID();
  const record: SeoRecord = { ...fields, canonical: fields.canonical || new URL(fields.path, await seoOrigin()).toString(), id, sourcePath, kind: "existing", title: post.title, content: "", summary: "", published: true, override: true, aliases: [...new Set([...(previous?.aliases || []), ...(previous ? [previous.path] : []), sourcePath])].filter((path) => path !== fields.path), activation: { token, previous } };
  const pages = [...state.pages.filter((page) => page.id !== id), record];
  const native = await nativeSeoPages();
  assertSeoRouting(pages, [...native, { ...record, path: sourcePath, aliases: [], group: "Blogs", available: true, saved: false }]);
  const staged = await writeSeoState(pages, seoRevision, username);
  if (!staged) throw new SeoConflictError("SEO settings changed in another tab. Reload saved blogs before saving again.");
  try {
    const settings = revision === null ? await createBlog(post, username, token) : await saveBlog(post, revision, username, token);
    if (!settings) throw new SeoConflictError("This blog changed in another tab. Reload saved blogs before saving again.");
    return { settings, seo: fieldsFor(post, record, await seoOrigin()), seoRevision: staged.revision };
  } catch (error) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await readSeoState();
      if (current.pages.find((page) => page.id === id)?.activation?.token !== token) break;
      const restored = current.pages.filter((page) => page.id !== id);
      if (storedPrevious) restored.push(storedPrevious);
      if (await writeSeoState(restored, current.revision, username)) break;
    }
    throw error;
  }
}
