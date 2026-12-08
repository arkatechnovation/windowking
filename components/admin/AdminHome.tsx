"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { MAX_HERO_SLIDES, type HeroSettings } from "@/lib/hero-shared";
import AdminWorkspace from "./AdminWorkspace";
import { useAdminRequest } from "./useAdminRequest";

function HeroEditor() {
  const request = useAdminRequest();
  const [saved, setSaved] = useState<HeroSettings | null>(null);
  const [draft, setDraft] = useState<HeroSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const uploading = useRef(false);
  const dirty = Boolean(draft && saved && JSON.stringify(draft.slides) !== JSON.stringify(saved.slides));

  useEffect(() => {
    let active = true;
    request("/api/admin/home/hero").then((settings: HeroSettings) => {
      if (active) { setSaved(settings); setDraft(settings); }
    }).catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function reload() {
    if (dirty && !window.confirm("Discard your draft and reload the saved hero slides?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const settings: HeroSettings = await request("/api/admin/home/hero");
      setSaved(settings); setDraft(settings);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load hero slides."); }
    finally { setBusy(false); }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>, replaceId?: string) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || !draft || busy || uploading.current) return;
    setError(""); setMessage("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) {
      setError("Choose a PNG, JPG, or WebP image up to 5 MB."); input.value = ""; return;
    }
    uploading.current = true; setBusy(true);
    try {
      const { imageUrl } = await request("/api/admin/home/hero/images", { method: "POST", headers: { "Content-Type": file.type }, body: file });
      setDraft((current) => current && ({ ...current, slides: replaceId
        ? current.slides.map((slide) => slide.id === replaceId ? { ...slide, image: imageUrl } : slide)
        : [...current.slides, { id: crypto.randomUUID(), image: imageUrl }] }));
      setMessage("Image uploaded to your draft. Save hero slides to publish.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to upload this image."); }
    finally { input.value = ""; uploading.current = false; setBusy(false); }
  }

  function move(index: number, direction: number) {
    if (!draft) return;
    const slides = [...draft.slides];
    [slides[index], slides[index + direction]] = [slides[index + direction], slides[index]];
    setDraft({ ...draft, slides }); setMessage("");
  }

  function remove(id: string) {
    if (!draft || !window.confirm("Delete this slide from your draft? Save hero slides to publish the deletion.")) return;
    setDraft({ ...draft, slides: draft.slides.filter((slide) => slide.id !== id) }); setMessage("");
  }

  async function save() {
    if (!draft || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const settings: HeroSettings = await request("/api/admin/home/hero", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
      setSaved(settings); setDraft(settings); setMessage("Hero slides saved and published.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save hero slides."); }
    finally { setBusy(false); }
  }

  const buttonClass = "rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40";
  return <>
    <h1 className="text-3xl font-semibold tracking-tight">Home</h1>
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
      <h2 className="text-xl font-semibold">Hero section slides</h2>
      <p className="mt-2 text-sm leading-7 text-slate-500">Manage the images in the homepage hero. Changes go live when you save. Use wide PNG, JPG, or WebP images up to 5 MB and 24 megapixels. Maximum {MAX_HERO_SLIDES} slides.</p>
      {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {message && <p role="status" className="mt-5 rounded-lg bg-violet-50 p-4 text-sm text-violet-900">{message}</p>}
      {!draft ? <div className="mt-5"><p role="status" className="text-sm text-slate-500">{error ? "Hero slides could not be loaded." : "Loading hero slides..."}</p>{error && <button type="button" disabled={busy} onClick={reload} className={`mt-4 ${buttonClass}`}>Try again</button>}</div> : <fieldset disabled={busy} className="mt-6 min-w-0 space-y-6">
        <legend className="sr-only">Edit hero slides</legend>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={!dirty || busy} className="rounded-lg bg-[#362A71] px-5 py-3 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40">{busy ? "Working..." : "Save hero slides"}</button>
          <button type="button" disabled={!dirty || busy} onClick={() => { if (window.confirm("Discard your unsaved hero slide changes?")) { setDraft(saved); setError(""); setMessage(""); } }} className={buttonClass}>Discard draft</button>
          <button type="button" onClick={reload} className={buttonClass}>Reload saved slides</button>
          <span className="text-xs text-slate-500">{draft.slides.length} slides{dirty ? " · Unsaved changes" : ""}</span>
        </div>
        {draft.slides.length < MAX_HERO_SLIDES && <div className="rounded-xl border border-dashed border-slate-300 p-5"><label htmlFor="new-hero-slide" className="mb-3 block text-sm font-semibold">Add slide</label><input id="new-hero-slide" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => upload(event)} className="block w-full min-w-0 text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-[#362A71] file:px-4 file:py-2.5 file:font-semibold file:text-white" /></div>}
        {!draft.slides.length && <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">No hero slides. Add an image to create a slide. Saving an empty list removes all slideshow images.</p>}
        <div className="grid gap-5 lg:grid-cols-2">{draft.slides.map((slide, index) => <article key={slide.id} className="min-w-0 overflow-hidden rounded-xl border border-slate-200">
          <div className="relative aspect-video bg-slate-100"><Image src={slide.image} alt={`Hero slide ${index + 1}`} fill unoptimized className="object-contain" /></div>
          <div className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Slide {index + 1}</h3><div className="flex gap-2"><button type="button" aria-label={`Move slide ${index + 1} up`} disabled={busy || index === 0} onClick={() => move(index, -1)} className="rounded border border-slate-200 p-2 disabled:opacity-30"><ArrowUp size={16} /></button><button type="button" aria-label={`Move slide ${index + 1} down`} disabled={busy || index === draft.slides.length - 1} onClick={() => move(index, 1)} className="rounded border border-slate-200 p-2 disabled:opacity-30"><ArrowDown size={16} /></button></div></div>
            <label htmlFor={`replace-${slide.id}`} className="block text-sm font-medium">Replace image</label>
            <input id={`replace-${slide.id}`} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => upload(event, slide.id)} className="block w-full min-w-0 text-xs file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-2" />
            <button type="button" onClick={() => remove(slide.id)} className="inline-flex items-center gap-2 text-sm font-medium text-red-700"><Trash2 size={15} aria-hidden="true" />Delete slide</button>
          </div>
        </article>)}</div>
      </fieldset>}
    </section>
  </>;
}

export default function AdminHome() {
  return <AdminWorkspace>{() => <HeroEditor />}</AdminWorkspace>;
}
