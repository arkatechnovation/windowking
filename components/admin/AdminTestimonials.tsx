"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { MessageSquareQuote, Pencil, Plus, Trash2 } from "lucide-react";
import AdminWorkspace from "./AdminWorkspace";
import { useAdminRequest } from "./useAdminRequest";
import { MAX_TESTIMONIALS, REVIEW_CATEGORIES, type ReviewCategory, type Testimonial, type TestimonialSettings } from "@/lib/testimonials-shared";

const fieldClass = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F85A21] focus:ring-2 focus:ring-[#F85A21]/15 disabled:opacity-50";
const buttonClass = "rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-40";
const emptyReview = (category: ReviewCategory): Testimonial => ({ id: crypto.randomUUID(), category, name: "", role: "", content: "", rating: 5, src: "" });

function TestimonialsEditor() {
  const request = useAdminRequest();
  const [settings, setSettings] = useState<TestimonialSettings | null>(null);
  const [category, setCategory] = useState<ReviewCategory>("client");
  const [draft, setDraft] = useState<Testimonial | null>(null);
  const [original, setOriginal] = useState<Testimonial | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const uploadLock = useRef(false);
  const editor = useRef<HTMLFormElement>(null);
  const dirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(original));

  useEffect(() => {
    let active = true;
    request("/api/admin/testimonials").then((value: TestimonialSettings) => { if (active) setSettings(value); }).catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const canDiscard = () => !dirty || window.confirm("Discard your unsaved testimonial changes?");
  function open(review?: Testimonial) {
    if (!canDiscard()) return;
    const value = review ? { ...review } : emptyReview(category);
    setDraft(value); setOriginal(review ? { ...review } : null); setError(""); setSuccess("");
    window.requestAnimationFrame(() => editor.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function reload() {
    if (!canDiscard()) return;
    setBusy(true); setError(""); setSuccess("");
    try { setSettings(await request("/api/admin/testimonials")); setDraft(null); setOriginal(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load testimonials."); }
    finally { setBusy(false); }
  }

  async function publish(reviews: Testimonial[]) {
    if (!settings) throw new Error("Load the testimonials before saving.");
    const saved: TestimonialSettings = await request("/api/admin/testimonials", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reviews, revision: settings.revision }) });
    setSettings(saved);
    return saved;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !settings || busy) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const reviews = original ? settings.reviews.map((review) => review.id === draft.id ? draft : review) : [...settings.reviews, draft];
      await publish(reviews); setCategory(draft.category); setDraft(null); setOriginal(null);
      setSuccess("Testimonial saved and published.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save this testimonial."); }
    finally { setBusy(false); }
  }

  async function remove(review: Testimonial) {
    if (!settings || busy || !canDiscard() || !window.confirm(`Delete the testimonial by ${review.name}? This removes it from the website.`)) return;
    setBusy(true); setError(""); setSuccess("");
    try { await publish(settings.reviews.filter((entry) => entry.id !== review.id)); setDraft(null); setOriginal(null); setSuccess("Testimonial deleted."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete this testimonial."); }
    finally { setBusy(false); }
  }

  async function move(review: Testimonial, target: ReviewCategory) {
    if (!settings || busy || !canDiscard()) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      await publish(settings.reviews.map((entry) => entry.id === review.id ? { ...entry, category: target } : entry));
      setCategory(target); setDraft(null); setOriginal(null); setSuccess(`Testimonial moved to ${REVIEW_CATEGORIES[target]}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to move this testimonial."); }
    finally { setBusy(false); }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || !draft || busy || uploadLock.current) return;
    setError(""); setSuccess("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) { setError("Choose a PNG, JPG, or WebP photo up to 5 MB."); input.value = ""; return; }
    uploadLock.current = true; setBusy(true);
    try {
      const { imageUrl } = await request("/api/admin/testimonials/images", { method: "POST", headers: { "Content-Type": file.type }, body: file });
      setDraft((current) => current ? { ...current, src: imageUrl } : current);
      setSuccess("Photo uploaded. Save the testimonial to publish it.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to upload this photo."); }
    finally { input.value = ""; uploadLock.current = false; setBusy(false); }
  }

  const change = <K extends keyof Testimonial>(key: K, value: Testimonial[K]) => setDraft((current) => current ? { ...current, [key]: value } : current);
  return <>
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#F85A21]"><MessageSquareQuote size={16} />Customer voices</p><h1 className="text-3xl font-semibold tracking-tight">Testimonials</h1><p className="mt-3 text-sm leading-7 text-slate-500">Manage customer reviews and choose where each appears on your homepage.</p></div><button type="button" disabled={busy} onClick={reload} className={buttonClass}>Reload saved reviews</button></div>
    {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {success && <p role="status" className="mt-6 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-[#362A71]">{success}</p>}
    {!settings ? <p role="status" className="mt-8 text-sm text-slate-500">{error ? "Use Reload saved reviews to try again." : "Loading testimonials..."}</p> : <>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4"><div className="flex flex-wrap gap-2" aria-label="Testimonial categories">{(Object.keys(REVIEW_CATEGORIES) as ReviewCategory[]).map((key) => <button key={key} type="button" disabled={busy} aria-pressed={category === key} onClick={() => setCategory(key)} className={`rounded-lg px-4 py-3 text-sm font-semibold ${category === key ? "bg-[#362A71] text-white" : "border border-slate-200 bg-white text-[#362A71]"}`}>{REVIEW_CATEGORIES[key]} ({settings.reviews.filter((review) => review.category === key).length})</button>)}</div><button type="button" disabled={busy || settings.reviews.length >= MAX_TESTIMONIALS} onClick={() => open()} className="inline-flex items-center gap-2 rounded-lg bg-[#362A71] px-5 py-3 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40"><Plus size={16} />Add testimonial</button></div>
      {draft && <form ref={editor} onSubmit={save} className="mt-6 scroll-mt-28 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8"><fieldset disabled={busy} className="min-w-0 space-y-5"><legend className="mb-5 text-xl font-semibold">{original ? "Edit testimonial" : "New testimonial"}</legend>
        <div className="grid gap-5 sm:grid-cols-2"><label className="text-sm font-medium">Name<input name="name" required maxLength={120} value={draft.name} onChange={(event) => change("name", event.target.value)} className={fieldClass} /></label><label className="text-sm font-medium">Role / designation<input name="role" required maxLength={160} value={draft.role} onChange={(event) => change("role", event.target.value)} placeholder="e.g. Home Owner" className={fieldClass} /></label><label className="text-sm font-medium">Category<select name="category" value={draft.category} onChange={(event) => change("category", event.target.value as ReviewCategory)} className={fieldClass}>{(Object.keys(REVIEW_CATEGORIES) as ReviewCategory[]).map((key) => <option key={key} value={key}>{REVIEW_CATEGORIES[key]}</option>)}</select></label><label className="text-sm font-medium">Star rating<select name="rating" value={draft.rating} onChange={(event) => change("rating", Number(event.target.value))} className={fieldClass}>{[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating} star{rating === 1 ? "" : "s"}</option>)}</select></label></div>
        <label className="block text-sm font-medium">Review text<textarea name="content" required maxLength={4000} rows={5} value={draft.content} onChange={(event) => change("content", event.target.value)} className={fieldClass} /></label>
        <div className="rounded-xl border border-slate-200 p-5"><label htmlFor="testimonial-photo" className="block text-sm font-medium">Photo (optional)</label><p className="mt-2 text-xs text-slate-500">PNG, JPG, or WebP up to 5 MB and 24 megapixels.</p>{draft.src && <div className="relative mt-4 h-32 w-32 overflow-hidden rounded-xl"><Image src={draft.src} alt={draft.name || "Testimonial photo preview"} fill unoptimized className="object-cover" /></div>}<input id="testimonial-photo" type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} className="mt-4 block w-full min-w-0 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#362A71] file:px-4 file:py-2.5 file:text-white" />{draft.src && <button type="button" onClick={() => change("src", "")} className="mt-3 text-sm text-red-700">Remove photo</button>}</div>
        <div className="flex flex-wrap gap-3"><button type="submit" disabled={busy || !dirty} className="rounded-lg bg-[#362A71] px-5 py-3 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40">{busy ? "Working..." : original ? "Save testimonial" : "Create testimonial"}</button><button type="button" onClick={() => { if (canDiscard()) { setDraft(null); setOriginal(null); setError(""); setSuccess(""); } }} className={buttonClass}>Cancel</button></div>
      </fieldset></form>}
      <div className="mt-6 grid gap-5 xl:grid-cols-2">{settings.reviews.filter((review) => review.category === category).map((review) => <article key={review.id} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-6"><div className="flex items-center gap-4">{review.src ? <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full"><Image src={review.src} alt={review.name} fill unoptimized className="object-cover" /></div> : <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-violet-50 text-xl font-bold text-[#362A71]">{review.name.charAt(0)}</div>}<div className="min-w-0"><h2 className="break-words font-semibold">{review.name}</h2><p className="mt-1 break-words text-xs text-slate-500">{review.role}</p><p className="mt-1 text-sm text-[#F85A21]" aria-label={`${review.rating} out of 5 stars`}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</p></div></div><p className="mt-5 whitespace-pre-wrap break-words text-sm leading-7 text-slate-600">{review.content}</p><label className="mt-5 block text-xs font-semibold text-slate-500">Move to category<select aria-label={`Category for ${review.name}`} disabled={busy} value={review.category} onChange={(event) => move(review, event.target.value as ReviewCategory)} className={fieldClass}>{(Object.keys(REVIEW_CATEGORIES) as ReviewCategory[]).map((key) => <option key={key} value={key}>{REVIEW_CATEGORIES[key]}</option>)}</select></label><div className="mt-4 flex gap-4"><button type="button" disabled={busy} onClick={() => open(review)} className="inline-flex items-center gap-2 text-sm font-medium text-[#362A71]"><Pencil size={15} />Edit</button><button type="button" disabled={busy} onClick={() => remove(review)} className="inline-flex items-center gap-2 text-sm font-medium text-red-700"><Trash2 size={15} />Delete</button></div></article>)}</div>
      {!settings.reviews.some((review) => review.category === category) && <p className="mt-6 rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">No {REVIEW_CATEGORIES[category].toLowerCase()} yet. Add a testimonial to get started.</p>}
    </>}
  </>;
}

export default function AdminTestimonials() {
  return <AdminWorkspace>{() => <TestimonialsEditor />}</AdminWorkspace>;
}
