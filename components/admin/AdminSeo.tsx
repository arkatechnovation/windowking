"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Globe, Plus, Save } from "lucide-react";
import type { SeoAdminState, SeoPage } from "@/lib/seo-shared";
import { slugifyBlog } from "@/lib/blog-shared";
import AdminWorkspace from "./AdminWorkspace";
import { useAdminRequest } from "./useAdminRequest";
import BlogRichContent from "../BlogRichContent";

const PageEditor = dynamic(() => import("./BlogTextEditor"), { ssr: false, loading: () => <p className="p-5 text-sm text-slate-500">Loading page editor...</p> });
const fieldClass = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F85A21] focus:ring-2 focus:ring-[#F85A21]/15 disabled:opacity-50";
const buttonClass = "rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-40";
const blankPage = (): SeoPage => ({ id: "", kind: "custom", sourcePath: "", title: "", path: "", canonical: "", metaTitle: "", metaDescription: "", metaKeywords: "", content: "<p></p>", summary: "", published: false, override: true, aliases: [], group: "SEO pages", available: true, saved: false });

function SeoEditor() {
  const request = useAdminRequest();
  const [state, setState] = useState<SeoAdminState | null>(null);
  const [draft, setDraft] = useState<SeoPage | null>(null);
  const [original, setOriginal] = useState<SeoPage | null>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [pathEdited, setPathEdited] = useState(false);
  const [metaTitleEdited, setMetaTitleEdited] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const editorForm = useRef<HTMLFormElement>(null);
  const uploadLock = useRef(false);
  const dirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(original));

  useEffect(() => {
    let active = true;
    request("/api/admin/seo").then((data: SeoAdminState) => { if (active) setState(data); }).catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [request]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const canDiscard = () => !dirty || window.confirm("Discard your unsaved SEO changes?");
  function open(page?: SeoPage) {
    if (!canDiscard()) return;
    setDraft(page ? structuredClone(page) : blankPage()); setOriginal(page ? structuredClone(page) : null);
    setPathEdited(false); setMetaTitleEdited(false); setPreview(null); setError(""); setSuccess(""); setEditorKey((value) => value + 1);
    window.requestAnimationFrame(() => editorForm.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function change<K extends keyof SeoPage>(key: K, value: SeoPage[K]) { setDraft((page) => page ? { ...page, [key]: value } : page); setPreview(null); }
  async function reload() {
    if (!canDiscard()) return;
    setBusy(true); setError(""); setSuccess("");
    try { setState(await request("/api/admin/seo")); setDraft(null); setOriginal(null); setPreview(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load website pages."); }
    finally { setBusy(false); }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!draft || !state || busy) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const fields = { path: draft.path, canonical: draft.canonical, metaTitle: draft.metaTitle, metaDescription: draft.metaDescription, metaKeywords: draft.metaKeywords };
      const result: SeoAdminState & { savedId: string } = await request("/api/admin/seo", { method: draft.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(draft.id ? { id: draft.id } : {}), fields, title: draft.title, content: draft.content, published: draft.published, revision: state.revision }) });
      setState(result);
      const selected = result.pages.find((page) => page.id === result.savedId) || null;
      setDraft(selected ? structuredClone(selected) : null); setOriginal(selected ? structuredClone(selected) : null); setEditorKey((value) => value + 1); setPreview(null);
      setSuccess(selected?.kind === "custom" && !selected.published ? "SEO page draft saved. It is not visible on the website." : "SEO settings saved. The page and its metadata are up to date.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save SEO settings."); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!draft?.id || !state || busy) return;
    const custom = draft.kind === "custom";
    if (!window.confirm(custom ? `Delete "${draft.title}" and remove its SEO page from the website?` : "Reset this page's SEO and URL to their website defaults? Previous URLs will redirect to the original URL.")) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const result: SeoAdminState & { savedId: string } = await request("/api/admin/seo", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: draft.id, revision: state.revision }) });
      setState(result); const selected = result.pages.find((page) => page.id === result.savedId) || null;
      setDraft(selected ? structuredClone(selected) : null); setOriginal(selected ? structuredClone(selected) : null); setPreview(null);
      setSuccess(custom ? "SEO page deleted." : "Default SEO and the original URL restored.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to reset this page."); }
    finally { setBusy(false); }
  }
  async function upload(file: File) {
    if (uploadLock.current) throw new Error("Wait for the current upload to finish.");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) throw new Error("Choose a PNG, JPG, or WebP image up to 5 MB.");
    uploadLock.current = true; setBusy(true);
    try { return (await request("/api/admin/blogs/images", { method: "POST", headers: { "Content-Type": file.type }, body: file })).imageUrl as string; }
    finally { uploadLock.current = false; setBusy(false); }
  }
  async function showPreview() {
    if (!draft || busy) return;
    setBusy(true); setError("");
    try { setPreview((await request("/api/admin/blogs/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: draft.content }) })).description); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to preview page content."); }
    finally { setBusy(false); }
  }

  const pages = state?.pages.filter((page) => (group === "all" || page.group === group) && `${page.title} ${page.path} ${page.metaTitle}`.toLowerCase().includes(query.toLowerCase()));
  return <>
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#F85A21]"><Globe size={16} />Search engine settings</p><h1 className="text-3xl font-semibold tracking-tight">SEO</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-500">Manage public website pages, their URLs and meta fields, or create a new SEO page. Admin and system routes remain protected.</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={reload} className={buttonClass}>Reload website pages</button><button type="button" disabled={busy || !state} onClick={() => open()} className="inline-flex items-center gap-2 rounded-lg bg-[#362A71] px-5 py-3 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40"><Plus size={16} />Add SEO page</button></div></div>
    {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {success && <p role="status" className="mt-6 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-[#362A71]">{success}</p>}
    {!state ? <p role="status" className="mt-8 text-sm text-slate-500">{error ? "Reload website pages to try again." : "Loading website pages and SEO settings..."}</p> : <div className="mt-8 grid items-start gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="space-y-3 border-b border-slate-200 p-4"><h2 className="font-semibold">Website pages ({state.pages.length})</h2><input aria-label="Search website pages" placeholder="Search page or URL" value={query} onChange={(event) => setQuery(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" /><select aria-label="Page category" value={group} onChange={(event) => setGroup(event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"><option value="all">All page categories</option>{[...new Set(state.pages.map((page) => page.group))].sort().map((name) => <option key={name} value={name}>{name}</option>)}</select></div><div className="max-h-[70vh] space-y-2 overflow-y-auto p-3">{pages?.map((page) => <button key={page.id} type="button" disabled={busy} onClick={() => open(page)} className={`block w-full rounded-xl border p-4 text-left ${draft?.id === page.id ? "border-[#362A71] bg-[#362A71] text-white" : "border-slate-100 text-slate-700 hover:bg-violet-50"}`}><span className="block break-words text-sm font-semibold">{page.title}</span><span className={`mt-1 block break-all text-xs ${draft?.id === page.id ? "text-white/75" : "text-slate-500"}`}>{page.path}</span><span className={`mt-2 block text-[10px] font-semibold uppercase tracking-wide ${draft?.id === page.id ? "text-white/80" : "text-[#F85A21]"}`}>{!page.available ? "Source page unavailable" : page.kind === "custom" ? page.published ? "SEO page · Published" : "SEO page · Draft" : page.group}{page.saved && page.kind === "existing" ? " · Edited" : ""}</span></button>)}{!pages?.length && <p className="p-5 text-center text-sm text-slate-500">No matching pages.</p>}</div></section>
      {!draft ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm leading-7 text-slate-500">Select a website page to edit its SEO, or use Add SEO page to create a new page.</div> : <form ref={editorForm} onSubmit={save} className="min-w-0 scroll-mt-28 space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><fieldset disabled={busy} className="min-w-0 space-y-6"><legend className="mb-6 text-xl font-semibold">{draft.id ? draft.title : "New SEO page"}</legend>
        {!draft.available && <p className="rounded-lg bg-orange-50 p-4 text-sm text-orange-800">The source page is currently deleted or unpublished. Its SEO settings cannot make it publicly available.</p>}
        {draft.kind === "custom" && <div className="grid gap-5 sm:grid-cols-2"><label className="text-sm font-medium">Page heading<input required maxLength={200} value={draft.title} onChange={(event) => { const title = event.target.value; setDraft((page) => page ? { ...page, title, path: !page.id && !pathEdited ? `/${slugifyBlog(title)}` : page.path, metaTitle: !page.id && !metaTitleEdited ? title ? `${title} | Window King` : "" : page.metaTitle } : page); }} className={fieldClass} /></label><label className="text-sm font-medium">Publication status<select value={draft.published ? "published" : "draft"} onChange={(event) => change("published", event.target.value === "published")} className={fieldClass}><option value="draft">Draft</option><option value="published">Published</option></select></label></div>}
        <label className="block text-sm font-medium">Slug / URL path<input required maxLength={250} autoCapitalize="none" spellCheck={false} value={draft.path} onChange={(event) => { setPathEdited(true); change("path", event.target.value); }} placeholder="/windows-in-puri" className={fieldClass} /><span className="mt-2 block text-xs font-normal leading-6 text-slate-500">Use a relative website path. Changing an existing URL creates a permanent redirect from its old URLs. Paths already in use cannot be claimed.</span></label>
        {draft.kind === "existing" && <p className="break-all text-xs text-slate-500">Original website route: {draft.sourcePath}</p>}
        <label className="block text-sm font-medium">Canonical URL<input type="url" maxLength={2048} value={draft.canonical} onChange={(event) => change("canonical", event.target.value)} placeholder="https://your-domain.com/windows-in-puri" className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">Enter the full preferred URL. Leave blank to omit the canonical tag.</span></label>
        <label className="block text-sm font-medium">Meta title<input maxLength={200} value={draft.metaTitle} onChange={(event) => { setMetaTitleEdited(true); change("metaTitle", event.target.value); }} className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">{draft.metaTitle.length} characters · Blank uses the page default.</span></label>
        <label className="block text-sm font-medium">Meta description<textarea rows={4} maxLength={600} value={draft.metaDescription} onChange={(event) => change("metaDescription", event.target.value)} className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">{draft.metaDescription.length} characters · Blank uses the page default.</span></label>
        <label className="block text-sm font-medium">Meta keywords<textarea rows={2} maxLength={1000} value={draft.metaKeywords} onChange={(event) => change("metaKeywords", event.target.value)} placeholder="uPVC windows, aluminium doors, windows in Puri" className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">Separate keywords with commas. Blank removes the keywords tag.</span></label>
        <section className="rounded-xl border border-slate-200 bg-slate-50 p-5"><h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Meta preview</h2><p className="break-all text-xs text-slate-600">{draft.canonical || draft.path || "/your-page"}</p><p className="mt-2 break-words text-lg font-medium text-[#362A71]">{draft.metaTitle || draft.title || "Page title"}</p><p className="mt-2 break-words text-sm leading-6 text-slate-600">{draft.metaDescription || draft.summary || "The page's default description will be used."}</p></section>
        {draft.kind === "custom" && <section><h2 className="mb-3 text-sm font-medium">Page content</h2><PageEditor key={editorKey} label="Page content" initialHtml={draft.content} disabled={busy} onChange={(content) => change("content", content)} onUpload={upload} /><button type="button" onClick={showPreview} className={`mt-4 ${buttonClass}`}>Preview page content</button>{preview !== null && <div className="mt-5 rounded-xl border border-violet-200 p-5"><h2 className="mb-5 text-2xl font-bold text-[#362A71]">{draft.title}</h2><BlogRichContent html={preview} /></div>}</section>}
        {!!draft.aliases.length && <details className="rounded-lg border border-slate-200 p-4"><summary className="cursor-pointer text-sm font-medium">Previous URLs ({draft.aliases.length})</summary><ul className="mt-3 space-y-2 text-xs text-slate-500">{draft.aliases.map((path) => <li key={path} className="break-all">{path}</li>)}</ul></details>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5"><p className="text-xs text-slate-500">{busy ? "Please wait..." : dirty ? "Unsaved changes" : "All changes saved"}</p><div className="flex flex-wrap gap-2">{draft.id && draft.published && draft.available && <Link href={original?.path || draft.path} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1 ${buttonClass}`}>View <ArrowUpRight size={14} /></Link>}{draft.id && (draft.saved || draft.kind === "custom") && <button type="button" onClick={remove} className="rounded-lg border border-red-200 px-4 py-2.5 text-sm font-medium text-red-700">{draft.kind === "custom" ? "Delete page" : "Reset SEO"}</button>}<button type="submit" disabled={busy || !dirty} className="inline-flex items-center gap-2 rounded-lg bg-[#362A71] px-5 py-3 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40"><Save size={16} />{busy ? "Saving..." : draft.kind === "custom" && !draft.published ? "Save draft" : "Save SEO"}</button></div></div>
      </fieldset></form>}
    </div>}
  </>;
}

export default function AdminSeo() { return <AdminWorkspace>{() => <SeoEditor />}</AdminWorkspace>; }
