"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Images, Plus, Save, Star, Trash2 } from "lucide-react";
import AdminWorkspace from "./AdminWorkspace";
import { clearSession, getToken, sessionHeaders } from "./session";
import { MAX_PROJECT_IMAGES, validateProject, type ProjectSettings } from "@/lib/projects-shared";
import type { ProjectCategory } from "@/lib/projects";
import { prepareImageUpload } from "@/lib/client-image-upload";

const fieldClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F85A21] focus:ring-2 focus:ring-[#F85A21]/15 disabled:opacity-50";
const slugify = (name: string) => name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/g, "");

function ProjectsEditor() {
  const router = useRouter();
  const [rows, setRows] = useState<ProjectSettings[]>([]);
  const [saved, setSaved] = useState<ProjectSettings | null>(null);
  const [draft, setDraft] = useState<ProjectCategory | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [revision, setRevision] = useState(0);
  const uploadController = useRef<AbortController | null>(null);
  const busy = saving || uploading || creating || deleting;
  const dirty = Boolean(saved && draft && JSON.stringify(saved.project) !== JSON.stringify(draft));

  const request = useCallback(async (url: string, init?: RequestInit) => {
    const token = getToken();
    if (!token) { router.replace("/admin"); throw new Error("Please sign in to continue."); }
    const headers = new Headers(init?.headers);
    let body = init?.body;
    if (body instanceof Blob && /^image\/(png|jpeg|webp)$/.test(headers.get("Content-Type") || "")) {
      body = await prepareImageUpload(body, init?.signal ?? undefined); headers.set("Content-Type", "image/webp");
    }
    new Headers(sessionHeaders(token)).forEach((value, key) => headers.set(key, value));
    const response = await fetch(url, { ...init, body, headers, cache: "no-store" });
    if (response.status === 401) { clearSession(); router.replace("/admin"); throw new Error("Your session has expired. Please sign in again."); }
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Unable to complete this request.");
    return data;
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    void request("/api/admin/projects", { signal: controller.signal }).then((data: { categories: ProjectSettings[] }) => {
      if (controller.signal.aborted) return;
      setRows(data.categories);
      const first = data.categories[0] || null;
      setSaved(first);
      setDraft(first ? structuredClone(first.project) : null);
      setShowCreate(!first);
    }).catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load projects."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); uploadController.current?.abort(); };
  }, [request, revision]);

  function reload() {
    setLoading(true); setError(""); setSuccess(""); setShowCreate(false); setConfirmDelete(false);
    setRevision((value) => value + 1);
  }

  function selectCategory(value: string) {
    if (dirty) { setError("Save or discard your changes before switching categories."); return; }
    const row = rows.find((entry) => entry.project.slug === value);
    if (!row) return;
    setSaved(row); setDraft(structuredClone(row.project)); setError(""); setSuccess(""); setShowCreate(false); setConfirmDelete(false);
  }

  function edit<K extends keyof ProjectCategory>(key: K, value: ProjectCategory[K]) {
    setDraft((current) => current ? { ...current, [key]: value } : current);
    setSuccess("");
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || dirty) return;
    setCreating(true); setError(""); setSuccess("");
    try {
      const project = validateProject({ slug, title: name, navTitle: name.trim().slice(0, 100), description, image: "", images: [], stats: [] });
      const created: ProjectSettings = await request("/api/admin/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(project) });
      setRows((current) => [...current, created]); setSaved(created); setDraft(structuredClone(created.project));
      setShowCreate(false); setName(""); setSlug(""); setDescription(""); setSlugEdited(false);
      setSuccess("Category created. Upload images below and save your changes.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create category."); }
    finally { setCreating(false); }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !saved || busy) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      const project = validateProject(draft);
      const updated: ProjectSettings = await request(`/api/admin/projects/categories/${saved.project.slug}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ project, revision: saved.revision }) });
      setSaved(updated); setDraft(structuredClone(updated.project));
      setRows((current) => current.map((row) => row.project.slug === updated.project.slug ? updated : row));
      setSuccess("Category changes published to the website.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save category."); }
    finally { setSaving(false); }
  }

  async function deleteCategory() {
    if (!saved || busy || !confirmDelete) return;
    setDeleting(true); setError(""); setSuccess("");
    try {
      await request(`/api/admin/projects/categories/${saved.project.slug}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revision: saved.revision }) });
      const remaining = rows.filter((row) => row.project.slug !== saved.project.slug);
      const next = remaining[0] || null;
      setRows(remaining); setSaved(next); setDraft(next ? structuredClone(next.project) : null); setShowCreate(!next);
      setSuccess(`Category “${saved.project.title}” deleted from the website.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete category."); }
    finally { setDeleting(false); setConfirmDelete(false); }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>, replaceIndex?: number) {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    if (!draft || !files.length || busy) return;
    setError(""); setSuccess("");
    if ((replaceIndex === undefined && draft.images.length + files.length > MAX_PROJECT_IMAGES) || files.length > 20 || files.some((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024 || !file.size)) {
      setError(`Choose up to 20 PNG, JPG, or WebP files per upload, each up to 5 MB. Each category supports ${MAX_PROJECT_IMAGES} images.`); input.value = ""; return;
    }
    const controller = new AbortController();
    uploadController.current = controller;
    setUploading(true);
    try {
      for (let i = 0; i < files.length; i++) {
        setUploadStatus(`Uploading image ${i + 1} of ${files.length}...`);
        const result: { imageUrl: string } = await request("/api/admin/projects/images", { method: "POST", headers: { "Content-Type": files[i].type }, body: files[i], signal: controller.signal });
        if (controller.signal.aborted) break;
        setDraft((current) => {
          if (!current) return current;
          const images = [...current.images];
          const previous = replaceIndex === undefined ? "" : images[replaceIndex];
          if (replaceIndex === undefined) images.push(result.imageUrl); else images[replaceIndex] = result.imageUrl;
          return { ...current, images, image: !current.image || current.image === previous ? result.imageUrl : current.image };
        });
      }
      if (!controller.signal.aborted) setSuccess("Images uploaded to your draft. Save category to publish them.");
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to upload images. Completed uploads remain in your draft."); }
    finally { input.value = ""; setUploading(false); setUploadStatus(""); }
  }

  function removeImage(index: number) {
    if (!draft) return;
    const images = draft.images.filter((_, i) => i !== index);
    setDraft({ ...draft, images, image: draft.image === draft.images[index] ? images[0] || "" : draft.image });
    setSuccess("");
  }

  if (loading) return <p role="status" className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading project categories...</p>;
  return <>
    {error && <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><p>{error}</p><button onClick={reload} disabled={busy} className="mt-2 underline underline-offset-2">Reload saved categories (discards draft)</button></div>}
    {success && <p role="status" className="mb-6 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-800">{success}</p>}
    <div className="mb-6 flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-6">
      <div className="min-w-0 flex-1"><label htmlFor="project-category" className="mb-2 block text-sm font-medium">Select category</label><select id="project-category" value={saved?.project.slug || ""} disabled={busy || confirmDelete || !rows.length} onChange={(event) => selectCategory(event.target.value)} className={fieldClass}>{!rows.length && <option value="">No categories yet</option>}{rows.map((row) => <option key={row.project.slug} value={row.project.slug}>{row.project.title}</option>)}</select></div>
      <button type="button" disabled={busy || confirmDelete} onClick={() => { if (dirty) { setError("Save or discard your changes before creating another category."); return; } setShowCreate(!showCreate); setError(""); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium disabled:opacity-40"><Plus size={16} aria-hidden="true" />New category</button>
      <button type="button" disabled={busy || !saved || confirmDelete} onClick={() => { setConfirmDelete(true); setShowCreate(false); setError(""); setSuccess(""); }} className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700 disabled:opacity-40"><Trash2 size={16} aria-hidden="true" />Delete category</button>
    </div>
    {confirmDelete && saved && <section aria-labelledby="delete-category-heading" className="mb-6 space-y-4 rounded-xl border border-red-200 bg-red-50 p-6"><h2 id="delete-category-heading" className="font-semibold text-red-900">Delete “{saved.project.title}”?</h2><p className="text-sm leading-6 text-red-800">This removes the category and its project page from the website, project listings, and navigation. Its URL will no longer be available. Images used by other categories will remain intact.{dirty && " Your unsaved changes to this category will be discarded."}</p><div className="flex flex-wrap gap-3"><button type="button" disabled={busy} onClick={deleteCategory} className="rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{deleting ? "Deleting..." : "Yes, delete category"}</button><button type="button" disabled={busy} onClick={() => setConfirmDelete(false)} className="rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-900 disabled:opacity-50">Cancel</button></div></section>}
    {showCreate && <form onSubmit={create} className="mb-6 space-y-5 rounded-xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-semibold">Create project category</h2><fieldset disabled={busy} className="grid gap-5 lg:grid-cols-2"><div><label htmlFor="new-category-name" className="mb-2 block text-sm font-medium">Category name</label><input id="new-category-name" required maxLength={160} value={name} onChange={(event) => { setName(event.target.value); if (!slugEdited) setSlug(slugify(event.target.value)); }} className={fieldClass} /></div><div><label htmlFor="new-category-slug" className="mb-2 block text-sm font-medium">URL slug</label><input id="new-category-slug" required maxLength={80} value={slug} onChange={(event) => { setSlugEdited(true); setSlug(event.target.value); }} className={fieldClass} /><p className="mt-2 text-xs text-slate-500">/projects/{slug || 'your-category'} · Cannot be renamed after creation.</p></div><div className="lg:col-span-2"><label htmlFor="new-category-description" className="mb-2 block text-sm font-medium">Description (optional)</label><textarea id="new-category-description" rows={3} maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} className={fieldClass} /></div><button type="submit" className="w-fit rounded-lg bg-[#362A71] px-5 py-3 text-sm font-semibold text-white">{creating ? "Creating..." : "Create category"}</button></fieldset></form>}
    {saved && draft && !showCreate && <form onSubmit={publish}><fieldset disabled={busy || confirmDelete} className="min-w-0 space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6"><div className="mb-6 flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-lg font-semibold">{saved.project.title}</h2><p className="mt-1 text-xs text-slate-500">/projects/{saved.project.slug}</p></div><Link href={`/projects/${saved.project.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-[#362A71]">View page <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
        <div className="grid gap-5 lg:grid-cols-2"><div><label htmlFor="edit-category-title" className="mb-2 block text-sm font-medium">Category name</label><input id="edit-category-title" required maxLength={160} value={draft.title} onChange={(event) => edit("title", event.target.value)} className={fieldClass} /></div><div><label htmlFor="edit-category-nav-title" className="mb-2 block text-sm font-medium">Navigation label</label><input id="edit-category-nav-title" required maxLength={100} value={draft.navTitle} onChange={(event) => edit("navTitle", event.target.value)} className={fieldClass} /></div><div className="lg:col-span-2"><label htmlFor="edit-category-description" className="mb-2 block text-sm font-medium">Description</label><textarea id="edit-category-description" rows={3} maxLength={2000} value={draft.description} onChange={(event) => edit("description", event.target.value)} className={fieldClass} /></div></div>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-6"><div className="mb-6"><h2 className="text-lg font-semibold">Category images <span className="text-sm font-normal text-slate-500">({draft.images.length})</span></h2><p className="mt-2 text-sm leading-6 text-slate-500">Add images to this category, replace existing images, or remove them. Select a cover for the project card and category page. Changes appear on the website after saving.</p><label htmlFor="project-images-upload" className="mb-2 mt-5 block text-sm font-medium">Upload images</label><input id="project-images-upload" type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={upload} className="block w-full min-w-0 text-sm text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-[#362A71] file:px-4 file:py-3 file:text-sm file:font-semibold file:text-white" /><p className="mt-2 text-xs text-slate-500">PNG, JPG, or WebP, up to 5 MB each. Up to 20 files per upload.</p></div>
        {uploadStatus && <p role="status" className="mb-5 rounded-lg bg-violet-50 p-4 text-sm text-[#362A71]">{uploadStatus}</p>}
        {!draft.images.length && <p className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No images in this category. Upload an image to get started.</p>}
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{draft.images.map((image, index) => <article key={`${image}-${index}`} className="min-w-0 overflow-hidden rounded-xl border border-slate-200"><div className="relative h-44 bg-slate-50"><Image src={image} alt={`${draft.title} image ${index + 1}`} fill unoptimized className="object-cover" />{draft.image === image && <span className="absolute left-3 top-3 rounded-full bg-[#362A71] px-3 py-1 text-xs font-semibold text-white">Cover image</span>}</div><div className="space-y-3 p-4"><button type="button" disabled={draft.image === image} onClick={() => edit("image", image)} className="inline-flex items-center gap-2 text-xs font-medium text-[#362A71] disabled:opacity-50"><Star size={14} aria-hidden="true" />{draft.image === image ? "Selected cover" : "Set as cover"}</button><div><label htmlFor={`replace-project-${index}`} className="mb-2 block text-xs font-medium text-slate-500">Replace image {index + 1}</label><input id={`replace-project-${index}`} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => upload(event, index)} className="block w-full min-w-0 text-[10px] text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-2 file:text-xs" /></div><button type="button" onClick={() => removeImage(index)} className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700"><Trash2 size={14} aria-hidden="true" />Remove image</button></div></article>)}</div>
      </section>
      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-lg"><p className="text-xs text-slate-500">{uploading ? uploadStatus : dirty ? "You have unpublished changes" : "All changes saved"}</p><div className="flex gap-2"><button type="button" disabled={!dirty} onClick={() => { setDraft(structuredClone(saved.project)); setError(""); setSuccess(""); }} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Discard draft</button><button type="submit" disabled={!dirty || busy} className="inline-flex items-center gap-2 rounded-lg bg-[#362A71] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"><Save size={16} aria-hidden="true" />{saving ? "Saving..." : "Save category"}</button></div></div>
    </fieldset></form>}
  </>;
}

export default function AdminProjects() {
  return <AdminWorkspace>{() => <><p className="mb-4 flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-[#F85A21]"><Images size={16} aria-hidden="true" />Project management</p><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Projects</h1><p className="mb-8 mt-3 text-sm leading-7 text-slate-500">Manage categories and the images displayed on each project page.</p><ProjectsEditor /></>}</AdminWorkspace>;
}
