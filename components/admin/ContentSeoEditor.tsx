"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { SeoFields, SeoPage } from "@/lib/seo-shared";
import { useAdminRequest } from "./useAdminRequest";

type Result = { page: SeoPage; revision: number };
const fieldsFor = (page: SeoPage): SeoFields => ({ path: page.path, canonical: page.canonical, metaTitle: page.metaTitle, metaDescription: page.metaDescription, metaKeywords: page.metaKeywords });
const emptyFields: SeoFields = { path: "", canonical: "", metaTitle: "", metaDescription: "", metaKeywords: "" };
const fieldClass = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F85A21] focus:ring-2 focus:ring-[#F85A21]/15 disabled:opacity-50";

export default function ContentSeoEditor({ sourcePath, refreshKey, disabled, published, onDirtyChange, onBusyChange }: { sourcePath: string | null; refreshKey?: number; disabled: boolean; published?: boolean; onDirtyChange: (dirty: boolean) => void; onBusyChange: (busy: boolean) => void }) {
  const request = useAdminRequest();
  const [loaded, setLoaded] = useState<Result | null>(null);
  const [fields, setFields] = useState<SeoFields>(emptyFields);
  const [loading, setLoading] = useState(Boolean(sourcePath));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const baseline = loaded ? fieldsFor(loaded.page) : emptyFields;
  const dirty = Boolean(loaded && JSON.stringify(fields) !== JSON.stringify(baseline));
  const dirtyRef = useRef(false);

  useEffect(() => { dirtyRef.current = dirty; onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => () => { onDirtyChange(false); onBusyChange(false); }, [onDirtyChange, onBusyChange]);
  const load = useCallback(async (signal?: AbortSignal) => {
    if (!sourcePath) return;
    setLoading(true); setError(""); setSuccess("");
    try {
      const result: Result = await request(`/api/admin/seo/content?path=${encodeURIComponent(sourcePath)}`, { signal });
      if (signal?.aborted) return;
      setLoaded(result); setFields(fieldsFor(result.page));
    } catch (cause) { if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Unable to load SEO settings."); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [sourcePath, request]);
  useEffect(() => {
    if (dirtyRef.current) return;
    const controller = new AbortController(); void load(controller.signal);
    return () => controller.abort();
  }, [load, refreshKey]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!sourcePath || !loaded || disabled || saving) return;
    setSaving(true); onBusyChange(true); setError(""); setSuccess("");
    try {
      const result: Result = await request("/api/admin/seo/content", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourcePath, fields, revision: loaded.revision }) });
      setLoaded(result); setFields(fieldsFor(result.page)); setSuccess("SEO settings saved. They are also available in the SEO module.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save SEO settings."); }
    finally { setSaving(false); onBusyChange(false); }
  }
  function change(key: keyof SeoFields, value: string) { setFields((current) => ({ ...current, [key]: value })); setSuccess(""); }
  const blocked = disabled || loading || saving || !sourcePath || !loaded;
  return <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
    <h2 className="text-lg font-semibold text-[#362A71]">SEO settings</h2>
    <p className="mt-2 text-xs leading-6 text-slate-500">Manage the public URL and search metadata here. Save SEO separately from the content; both editors use the same settings as the SEO module.</p>
    {!sourcePath && <p className="mt-3 text-sm text-slate-500">Save this blog, category, or product first to edit its SEO settings.</p>}
    {loading && <p role="status" className="mt-3 text-sm text-slate-500">Loading SEO settings...</p>}
    {loaded && !(published ?? loaded.page.published) && <p className="mt-3 rounded-lg bg-orange-50 p-3 text-xs leading-6 text-orange-800">This blog is a draft. Its SEO settings will apply when the blog is published; the draft stays private.</p>}
    {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {success && <p role="status" className="mt-4 rounded-lg bg-violet-50 p-3 text-sm text-[#362A71]">{success}</p>}
    <form onSubmit={save} className="mt-5"><fieldset disabled={blocked} className="min-w-0 space-y-5"><legend className="sr-only">SEO fields</legend>
      <label className="block text-sm font-medium">Slug / URL path<input required maxLength={250} autoCapitalize="none" spellCheck={false} value={fields.path} onChange={(event) => change("path", event.target.value)} placeholder={sourcePath || "/your-page-url"} className={fieldClass} /><span className="mt-2 block text-xs font-normal leading-6 text-slate-500">Old URLs redirect to the new URL. The content identifier above stays fixed.</span></label>
      <label className="block text-sm font-medium">Canonical URL<input type="url" maxLength={2048} value={fields.canonical} onChange={(event) => change("canonical", event.target.value)} placeholder="https://your-domain.com/your-page-url" className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">Leave blank to omit the canonical tag.</span></label>
      <label className="block text-sm font-medium">Meta title<input maxLength={200} value={fields.metaTitle} onChange={(event) => change("metaTitle", event.target.value)} className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">{fields.metaTitle.length} characters · Blank uses the page default.</span></label>
      <label className="block text-sm font-medium">Meta description<textarea rows={3} maxLength={600} value={fields.metaDescription} onChange={(event) => change("metaDescription", event.target.value)} className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">{fields.metaDescription.length} characters · Blank uses the page default.</span></label>
      <label className="block text-sm font-medium">Meta keywords<textarea rows={2} maxLength={1000} value={fields.metaKeywords} onChange={(event) => change("metaKeywords", event.target.value)} className={fieldClass} /><span className="mt-2 block text-xs font-normal text-slate-500">Separate keywords with commas. Blank removes the keywords tag.</span></label>
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-slate-500">{dirty ? "Unsaved SEO changes" : ""}</span><div className="flex flex-wrap gap-2"><button type="button" disabled={!dirty} onClick={() => { if (loaded) { setFields(fieldsFor(loaded.page)); setError(""); setSuccess(""); } }} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm disabled:opacity-40">Discard SEO changes</button><button type="submit" disabled={blocked || !dirty} className="rounded-lg bg-[#362A71] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40">{saving ? "Saving SEO..." : "Save SEO"}</button></div></div>
    </fieldset></form>
    {sourcePath && <button type="button" disabled={disabled || loading || saving} onClick={() => { if (!dirty || window.confirm("Discard your unsaved SEO changes and reload saved SEO?")) void load(); }} className="mt-4 text-xs font-medium text-[#362A71] underline disabled:opacity-40">Reload SEO</button>}
  </section>;
}
