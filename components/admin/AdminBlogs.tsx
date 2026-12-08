"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ArrowUpRight, BookOpenText, Eye, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { slugifyBlog, type BlogEntry, type BlogSettings } from "@/lib/blog-shared";
import BlogRichContent from "../BlogRichContent";
import AdminWorkspace from "./AdminWorkspace";
import { useAdminRequest } from "./useAdminRequest";
import { SITE_KEYWORDS, type SeoFields } from "@/lib/seo-shared";

type EditorData = { posts: BlogSettings[]; seoBySlug: Record<string, SeoFields>; seoRevision: number; origin: string };
function defaultSeo(post: BlogEntry): SeoFields {
  return { path: `/blog/${post.slug}`, canonical: "", metaTitle: post.title ? `${post.title} | Window King Blog | Window King` : "", metaDescription: post.excerpt, metaKeywords: SITE_KEYWORDS };
}

const BlogTextEditor = dynamic(() => import("./BlogTextEditor"), { ssr: false, loading: () => <p className="p-6 text-sm text-slate-500">Loading description editor...</p> });
const fieldClass = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F85A21] focus:ring-2 focus:ring-[#F85A21]/15 disabled:opacity-50";
const buttonClass = "rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-40";
function blankPost(): BlogEntry {
  return { slug: "", title: "", publishedOn: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), excerpt: "", image: "", category: "", description: "<p></p>", status: "draft", readTime: "1 min read" };
}

function BlogsEditor() {
  const request = useAdminRequest();
  const [posts, setPosts] = useState<BlogSettings[] | null>(null);
  const [draft, setDraft] = useState<BlogEntry | null>(null);
  const [original, setOriginal] = useState<BlogSettings | null>(null);
  const [slugEdited, setSlugEdited] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [seo, setSeo] = useState<SeoFields>(defaultSeo(blankPost()));
  const [originalSeo, setOriginalSeo] = useState<SeoFields | null>(null);
  const [seoBySlug, setSeoBySlug] = useState<Record<string, SeoFields>>({});
  const [seoRevision, setSeoRevision] = useState(0);
  const [origin, setOrigin] = useState("");
  const [autoCanonical, setAutoCanonical] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<BlogSettings | null>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const uploadLock = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const previewPanel = useRef<HTMLElement>(null);
  const dirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(original?.post));
  const seoDirty = Boolean(draft && JSON.stringify(seo) !== JSON.stringify(originalSeo));
  const busy = saving || uploading;
  const automaticCanonical = origin && seo.path.startsWith("/") ? `${origin}${seo.path}` : "";

  function loadData(value: EditorData) { setPosts(value.posts); setSeoBySlug(value.seoBySlug); setSeoRevision(value.seoRevision); setOrigin(value.origin); }

  useEffect(() => {
    let active = true;
    request("/api/admin/blogs").then((value: EditorData) => { if (active) loadData(value); }).catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [request]);
  useEffect(() => {
    if (!dirty && !seoDirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, seoDirty]);
  useEffect(() => {
    const dialog = deleteDialog.current;
    if (deleteTarget && !dialog?.open) dialog?.showModal();
    if (!deleteTarget && dialog?.open) dialog.close();
  }, [deleteTarget]);

  const canDiscard = () => (!dirty && !seoDirty) || window.confirm("Discard your unsaved blog or SEO changes?");
  function open(row?: BlogSettings) {
    if (!canDiscard()) return;
    setDraft(row ? structuredClone(row.post) : blankPost()); setOriginal(row ? structuredClone(row) : null);
    const fields = row ? seoBySlug[row.post.slug] || defaultSeo(row.post) : defaultSeo(blankPost());
    const automatic = !fields.canonical || fields.canonical === `${origin}${fields.path}`;
    const editable = { ...fields, canonical: automatic ? "" : fields.canonical };
    setSeo(editable); setOriginalSeo(editable); setAutoCanonical(automatic);
    setSlugEdited(false); setPreview(null); setError(""); setSuccess(""); setEditorKey((value) => value + 1);
    window.requestAnimationFrame(() => form.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function change<K extends keyof BlogEntry>(key: K, value: BlogEntry[K]) {
    if (draft && key === "excerpt") setSeo((current) => current.metaDescription === draft.excerpt ? { ...current, metaDescription: value as string } : current);
    if (!original && key === "slug") setSeo((current) => current.path === `/blog/${draft?.slug}` ? { ...current, path: `/blog/${value}` } : current);
    setDraft((current) => current ? { ...current, [key]: value } : current); setPreview(null);
  }
  function changeTitle(title: string) {
    if (!draft) return;
    const slug = !original && !slugEdited ? slugifyBlog(title) : draft.slug;
    setSeo((current) => ({ ...current, path: !original && current.path === `/blog/${draft.slug}` ? `/blog/${slug}` : current.path, metaTitle: current.metaTitle === defaultSeo(draft).metaTitle ? defaultSeo({ ...draft, title }).metaTitle : current.metaTitle }));
    setDraft({ ...draft, title, slug }); setPreview(null);
  }
  async function reload() {
    if (!canDiscard()) return;
    setSaving(true); setError(""); setSuccess("");
    try { loadData(await request("/api/admin/blogs")); setDraft(null); setOriginal(null); setPreview(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load blogs."); }
    finally { setSaving(false); }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!draft || busy) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      const result: { settings: BlogSettings; seo: SeoFields; seoRevision: number } = await request("/api/admin/blogs/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ post: draft, revision: original?.revision ?? null, seo: { ...seo, canonical: autoCanonical ? "" : seo.canonical }, seoRevision }) });
      const saved = result.settings;
      setSeoRevision(result.seoRevision); setSeoBySlug((current) => ({ ...current, [saved.post.slug]: result.seo }));
      const savedFields = { ...result.seo, canonical: autoCanonical ? "" : result.seo.canonical };
      setSeo(savedFields); setOriginalSeo(savedFields);
      setPosts((rows) => rows?.some((row) => row.post.slug === saved.post.slug) ? rows.map((row) => row.post.slug === saved.post.slug ? saved : row) : [...(rows || []), saved]);
      setDraft(structuredClone(saved.post)); setOriginal(saved); setEditorKey((value) => value + 1); setPreview(null);
      setSuccess(saved.post.status === "published" ? "Blog saved and published." : "Draft saved. It is not visible on the website.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save this blog."); }
    finally { setSaving(false); }
  }
  async function remove(row: BlogSettings) {
    if (busy || deleteTarget?.post.slug !== row.post.slug) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      await request(`/api/admin/blogs/posts/${row.post.slug}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revision: row.revision }) });
      setPosts((rows) => rows?.filter((entry) => entry.post.slug !== row.post.slug) || []); setDraft(null); setOriginal(null); setPreview(null); setSuccess("Blog deleted.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete this blog."); }
    finally { setSaving(false); setDeleteTarget(null); }
  }
  async function upload(file: File) {
    if (uploadLock.current) throw new Error("Wait for the current image upload to finish.");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) throw new Error("Choose a PNG, JPG, or WebP image up to 5 MB.");
    uploadLock.current = true; setUploading(true); setError("");
    try { return (await request("/api/admin/blogs/images", { method: "POST", headers: { "Content-Type": file.type }, body: file })).imageUrl as string; }
    finally { uploadLock.current = false; setUploading(false); }
  }
  async function cover(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget; const file = input.files?.[0]; if (!file) return;
    try { change("image", await upload(file)); } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to upload this cover image."); }
    finally { input.value = ""; }
  }
  async function showPreview() {
    if (!draft || busy) return;
    setSaving(true); setError("");
    try {
      const result = await request("/api/admin/blogs/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: draft.description }) });
      setPreview(result.description); window.requestAnimationFrame(() => previewPanel.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to preview this blog."); }
    finally { setSaving(false); }
  }

  const visible = posts?.filter(({ post }) => (filter === "all" || post.status === filter) && `${post.title} ${post.category} ${post.excerpt}`.toLowerCase().includes(query.toLowerCase()));
  return <>
    <dialog ref={deleteDialog} aria-labelledby="delete-blog-title" aria-describedby="delete-blog-description" onCancel={(event) => { if (busy) event.preventDefault(); else setDeleteTarget(null); }} onClose={() => setDeleteTarget(null)} className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-[#362A71] shadow-2xl backdrop:bg-black/50">
      <h2 id="delete-blog-title" className="text-xl font-semibold">Delete blog permanently?</h2>
      <p id="delete-blog-description" className="mt-4 break-words text-sm leading-7 text-slate-600">Are you sure you want to delete <strong>{deleteTarget?.post.title}</strong>? This will remove the blog from the website. This action cannot be undone.</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3"><button type="button" autoFocus disabled={busy} onClick={() => setDeleteTarget(null)} className={buttonClass}>Cancel</button><button type="button" disabled={busy || !deleteTarget} onClick={() => { if (deleteTarget) void remove(deleteTarget); }} className="rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-40">{saving ? "Deleting..." : "Delete permanently"}</button></div>
    </dialog>
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#F85A21]"><BookOpenText size={16} />Articles and guides</p><h1 className="text-3xl font-semibold tracking-tight">Blogs</h1><p className="mt-3 text-sm leading-7 text-slate-500">Create articles, format descriptions, and manage drafts or published posts.</p></div><div className="flex flex-wrap gap-3"><button type="button" onClick={reload} disabled={busy} className={buttonClass}>Reload saved blogs</button><button type="button" onClick={() => open()} disabled={busy || !posts} className="inline-flex items-center gap-2 rounded-lg bg-[#362A71] px-5 py-3 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40"><Plus size={16} />Add blog</button></div></div>
    {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {success && <p role="status" className="mt-6 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-[#362A71]">{success}</p>}
    {!posts && <p role="status" className="mt-8 text-sm text-slate-500">{error ? "Use Reload saved blogs to try again." : "Loading blogs..."}</p>}
    {draft && <form ref={form} onSubmit={save} className="mt-8 scroll-mt-28 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8"><fieldset disabled={busy} className="min-w-0"><legend className="mb-6 text-xl font-semibold">{original ? "Edit blog" : "New blog"}</legend>
      <div className="grid min-w-0 gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]"><div className="min-w-0 space-y-6">
      <label className="block text-sm font-medium">Blog title<input name="title" required maxLength={200} value={draft.title} onChange={(event) => changeTitle(event.target.value)} className={fieldClass} /></label>
      <div className="grid gap-5 sm:grid-cols-2"><label className="text-sm font-medium">URL slug{original ? " (fixed)" : ""}<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} readOnly={Boolean(original)} value={draft.slug} onChange={(event) => { setSlugEdited(true); change("slug", event.target.value); }} className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">/blog/{draft.slug || "your-post-url"}</span></label><label className="text-sm font-medium">Category<input name="category" required maxLength={80} value={draft.category} onChange={(event) => change("category", event.target.value)} placeholder="e.g. Window Design" className={fieldClass} /></label><label className="text-sm font-medium">Publication date<input name="publishedOn" type="date" required value={draft.publishedOn} onChange={(event) => change("publishedOn", event.target.value)} className={fieldClass} /></label><label className="text-sm font-medium">Status<select value={draft.status} onChange={(event) => change("status", event.target.value as BlogEntry["status"])} className={fieldClass}><option value="draft">Draft</option><option value="published">Published</option></select><span className="mt-2 block text-xs font-normal text-slate-500">Published posts go live when saved. Dates do not schedule publishing.</span></label></div>
      <label className="block text-sm font-medium">Short summary<textarea name="excerpt" required rows={3} maxLength={600} value={draft.excerpt} onChange={(event) => change("excerpt", event.target.value)} className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">Shown on blog cards and used for the page description.</span></label>
      <section className="rounded-xl border border-slate-200 p-5"><label htmlFor="blog-cover" className="block text-sm font-medium">Cover image</label><p className="mt-2 text-xs text-slate-500">PNG, JPG, or WebP up to 5 MB and 24 megapixels.</p>{draft.image && <div className="relative mt-4 h-48 max-w-md overflow-hidden rounded-lg bg-slate-50"><Image src={draft.image} alt="Blog cover preview" fill unoptimized className="object-contain" /></div>}<input id="blog-cover" type="file" accept="image/png,image/jpeg,image/webp" onChange={cover} className="mt-4 block w-full min-w-0 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#362A71] file:px-4 file:py-2.5 file:text-white" /></section>
      <section><h2 className="mb-2 text-sm font-medium">Description</h2><p className="mb-4 text-xs leading-6 text-slate-500">Format your article, add links, tables, and images. Use Preview to check how it will appear. Reading time is calculated when saved.</p><BlogTextEditor key={editorKey} initialHtml={draft.description} disabled={busy} onChange={(description) => change("description", description)} onUpload={upload} /></section>
      </div><aside className="min-w-0 space-y-5 rounded-xl border border-violet-100 bg-[#F7F6FB] p-5 xl:self-start xl:sticky xl:top-28">
        <div><h2 className="text-lg font-semibold text-[#362A71]">SEO settings</h2><p className="mt-2 text-xs leading-6 text-slate-500">Fill these in before publishing. Blog content and SEO are saved together.</p></div>
        <label className="block text-sm font-medium">Slug URL<input name="seoPath" required maxLength={250} value={seo.path} onChange={(event) => setSeo((current) => ({ ...current, path: event.target.value }))} className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">Public website path, starting with /. Previous URLs redirect here.</span></label>
        <label className="block text-sm font-medium">Canonical URL<input name="canonical" type="url" maxLength={2048} value={autoCanonical ? automaticCanonical : seo.canonical} onChange={(event) => { const value = event.target.value; setAutoCanonical(!value); setSeo((current) => ({ ...current, canonical: value })); }} className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">Automatically follows the public URL. Edit to use a different canonical.</span></label>
        {!autoCanonical && <button type="button" onClick={() => { setAutoCanonical(true); setSeo((current) => ({ ...current, canonical: "" })); }} className="text-xs font-semibold text-[#362A71] underline">Use automatic canonical</button>}
        <label className="block text-sm font-medium">Meta title<input name="metaTitle" maxLength={200} value={seo.metaTitle} onChange={(event) => setSeo((current) => ({ ...current, metaTitle: event.target.value }))} className={fieldClass} /></label>
        <label className="block text-sm font-medium">Meta description<textarea name="metaDescription" rows={4} maxLength={600} value={seo.metaDescription} onChange={(event) => setSeo((current) => ({ ...current, metaDescription: event.target.value }))} className={fieldClass} /></label>
        <label className="block text-sm font-medium">Meta keywords<textarea name="metaKeywords" rows={3} maxLength={1000} value={seo.metaKeywords} onChange={(event) => setSeo((current) => ({ ...current, metaKeywords: event.target.value }))} className={fieldClass} /></label>
      </aside></div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs text-slate-500">{uploading ? "Uploading image..." : dirty || seoDirty ? "Unsaved changes" : "All changes saved"}</p><div className="flex flex-wrap gap-2"><button type="button" onClick={showPreview} className={`inline-flex items-center gap-2 ${buttonClass}`}><Eye size={15} />Preview</button><button type="button" onClick={() => { if (canDiscard()) { setDraft(null); setOriginal(null); setPreview(null); } }} className={buttonClass}>Cancel</button><button type="submit" disabled={busy || (!dirty && !seoDirty)} className="inline-flex items-center gap-2 rounded-lg bg-[#362A71] px-5 py-3 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40"><Save size={16} />{saving ? "Saving..." : draft.status === "published" ? "Save and publish" : "Save draft"}</button></div></div>
    </fieldset></form>}
    {draft && preview !== null && <section ref={previewPanel} className="mt-6 scroll-mt-28 rounded-2xl border border-violet-200 bg-white p-6 sm:p-10"><div className="mb-6 flex items-center justify-between gap-4"><p className="text-xs font-semibold uppercase tracking-widest text-[#F85A21]">Draft preview</p><button type="button" onClick={() => setPreview(null)} className={buttonClass}>Close preview</button></div><p className="text-xs font-bold text-[#F85A21]">{draft.category}</p><h2 className="mt-3 text-3xl font-bold text-[#362A71]">{draft.title || "Untitled blog"}</h2><p className="mb-8 mt-4 leading-7 text-slate-500">{draft.excerpt}</p>{draft.image && <div className="relative mb-8 h-72 overflow-hidden rounded-xl"><Image src={draft.image} alt={draft.title || "Blog cover"} fill unoptimized className="object-cover" /></div>}<BlogRichContent html={preview} /></section>}
    {posts && <section className="mt-8"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Saved blogs ({posts.length})</h2><div className="flex flex-wrap gap-2"><input aria-label="Filter blogs" placeholder="Search title or category" value={query} onChange={(event) => setQuery(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" /><select aria-label="Filter by publication status" value={filter} onChange={(event) => setFilter(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"><option value="all">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option></select></div></div><div className="grid gap-5 lg:grid-cols-2">{visible?.map((row) => <article key={row.post.slug} className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="relative h-44 bg-slate-50"><Image src={row.post.image} alt={row.post.title} fill unoptimized className="object-cover" /></div><div className="p-6"><div className="flex flex-wrap gap-3 text-xs"><span className={`rounded-full px-3 py-1 font-semibold ${row.post.status === "published" ? "bg-violet-50 text-[#362A71]" : "bg-orange-50 text-orange-800"}`}>{row.post.status === "published" ? "Published" : "Draft"}</span><span className="py-1 text-slate-500">{row.post.category} · {row.post.publishedOn}</span></div><h3 className="mt-4 break-words text-lg font-semibold">{row.post.title}</h3><p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-500">{row.post.excerpt}</p><p className="mt-3 break-all text-xs text-slate-400">/blog/{row.post.slug}</p><div className="mt-5 flex flex-wrap gap-4"><button type="button" disabled={busy} onClick={() => open(row)} className="inline-flex items-center gap-2 text-sm font-medium text-[#362A71]"><Pencil size={15} />Edit</button><button type="button" disabled={busy} onClick={() => { if (!busy && canDiscard()) setDeleteTarget(row); }} className="inline-flex items-center gap-2 text-sm font-medium text-red-700"><Trash2 size={15} />Delete</button>{row.post.status === "published" && <Link href={`/blog/${row.post.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-[#362A71]">View <ArrowUpRight size={15} /></Link>}</div></div></article>)}</div>{!visible?.length && <p className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">No blogs found. Add a blog or adjust your filters.</p>}</section>}
  </>;
}

export default function AdminBlogs() {
  return <AdminWorkspace>{() => <BlogsEditor />}</AdminWorkspace>;
}
