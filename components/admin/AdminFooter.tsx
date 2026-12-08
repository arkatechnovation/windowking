"use client";

import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpRight, Eye, PanelsTopLeft, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import AdminWorkspace from "./AdminWorkspace";
import FooterLogoUpload from "./FooterLogoUpload";
import { clearSession, getToken, sessionHeaders } from "./session";
import Footer from "@/components/Footer";
import FooterMarquee from "@/components/FooterMarquee";
import { CONTACT_ICONS, SOCIAL_ICONS, validateFooterContent, type FooterContent, type FooterSettings } from "@/lib/footer-shared";

const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 disabled:opacity-50";

function Field({ label, value, onChange, multiline = false, maxLength = 2048, hint }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean; maxLength?: number; hint?: string }) {
  const id = useId();
  return <div><label htmlFor={id} className="mb-2 block text-sm font-medium">{label}</label>{multiline ? <textarea id={id} rows={3} value={value} maxLength={maxLength} onChange={(event) => onChange(event.target.value)} className={inputClass} /> : <input id={id} value={value} maxLength={maxLength} onChange={(event) => onChange(event.target.value)} className={inputClass} />}{hint && <p className="mt-2 text-xs leading-5 text-slate-500">{hint}</p>}</div>;
}

function IconField({ value, options, onChange }: { value: string; options: readonly string[]; onChange: (value: string) => void }) {
  const id = useId();
  return <div><label htmlFor={id} className="mb-2 block text-sm font-medium">Icon</label><select id={id} className={inputClass} value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option} value={option}>{option.charAt(0).toUpperCase() + option.slice(1)}</option>)}</select></div>;
}

function Section({ title, description, children, open = false }: { title: string; description: string; children: ReactNode; open?: boolean }) {
  return <details open={open} className="group rounded-xl border border-slate-200 bg-white"><summary className="cursor-pointer rounded-xl px-6 py-5 text-base font-semibold outline-offset-4"><span>{title}</span><span className="mt-1 block text-sm font-normal leading-6 text-slate-500">{description}</span></summary><div className="space-y-5 border-t border-slate-100 p-6">{children}</div></details>;
}

function Items<T extends { id: string }>({ title, items, onChange, create, children }: { title: string; items: T[]; onChange: (items: T[]) => void; create: () => T; children: (item: T, change: (item: T) => void) => ReactNode }) {
  function move(index: number, offset: number) {
    const next = [...items];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    onChange(next);
  }
  return <div className="space-y-4">
    {!items.length && <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No {title.toLowerCase()} to display. Add an item to create one.</p>}
    {items.map((item, index) => <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Item {index + 1}</p><div className="flex gap-2"><button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Move item ${index + 1} up`} className="rounded-lg border border-slate-200 bg-white p-2 disabled:opacity-30"><ArrowUp size={15} aria-hidden="true" /></button><button type="button" onClick={() => move(index, 1)} disabled={index === items.length - 1} aria-label={`Move item ${index + 1} down`} className="rounded-lg border border-slate-200 bg-white p-2 disabled:opacity-30"><ArrowDown size={15} aria-hidden="true" /></button><button type="button" onClick={() => onChange(items.filter((entry) => entry.id !== item.id))} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700"><Trash2 size={14} aria-hidden="true" />Remove</button></div></div>
      <div className="grid gap-4 lg:grid-cols-2">{children(item, (next) => onChange(items.map((entry) => entry.id === item.id ? next : entry)))}</div>
    </div>)}
    <button type="button" disabled={items.length >= 50} onClick={() => onChange([...items, create()])} className="inline-flex items-center gap-2 rounded-lg border border-emerald-900/20 px-4 py-2.5 text-sm font-medium text-[#143c35] hover:bg-emerald-50 disabled:opacity-40"><Plus size={16} aria-hidden="true" />Add {title.toLowerCase()}</button>
  </div>;
}

function FooterEditor() {
  const router = useRouter();
  const [saved, setSaved] = useState<FooterSettings | null>(null);
  const [draft, setDraft] = useState<FooterContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [revision, setRevision] = useState(0);
  const [preview, setPreview] = useState<FooterContent | null>(null);
  const request = useCallback(async (init?: RequestInit): Promise<FooterSettings> => {
    const token = getToken();
    if (!token) { router.replace("/admin"); throw new Error("Please sign in to continue."); }
    const headers = new Headers(init?.headers);
    new Headers(sessionHeaders(token)).forEach((value, key) => headers.set(key, value));
    const response = await fetch("/api/admin/footer", { ...init, headers, cache: "no-store" });
    if (response.status === 401) { clearSession(); router.replace("/admin"); throw new Error("Your session has expired. Please sign in again."); }
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Unable to load footer settings.");
    return data;
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    void request({ signal: controller.signal })
      .then((settings) => { if (!controller.signal.aborted) { setSaved(settings); setDraft(structuredClone(settings.content)); setPreview(null); } })
      .catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load footer settings."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, revision]);

  function change<K extends keyof FooterContent>(key: K, value: FooterContent[K]) {
    setDraft((current) => current ? { ...current, [key]: value } : current);
    setSuccess("");
    setPreview(null);
  }

  function reload() {
    setLoading(true);
    setError("");
    setSuccess("");
    setRevision((value) => value + 1);
  }

  function changeLogo(logoUrl: string) {
    setDraft((current) => current ? { ...current, brand: { ...current.brand, logoUrl } } : current);
    setSuccess("");
    setPreview(null);
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !saved || saving || uploadingLogo) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const content = validateFooterContent(draft);
      const settings = await request({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content, revision: saved.revision }) });
      setSaved(settings);
      setDraft(structuredClone(settings.content));
      setPreview(null);
      setSuccess("Footer changes saved and published to the website.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to publish footer changes.");
    } finally { setSaving(false); }
  }

  function showPreview() {
    try { setPreview(validateFooterContent(draft)); setError(""); } catch (cause) { setPreview(null); setError((cause as Error).message); }
  }

  const dirty = Boolean(saved && draft && JSON.stringify(saved.content) !== JSON.stringify(draft));
  if (loading) return <p role="status" className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading footer settings...</p>;
  if (!saved || !draft) return <div className="rounded-xl border border-red-200 bg-red-50 p-6"><p role="alert" className="text-sm text-red-800">{error || "Unable to load footer settings."}</p><button onClick={reload} className="mt-4 rounded-lg bg-[#143c35] px-4 py-2.5 text-sm text-white">Retry loading</button></div>;

  return <>
    <div className="mb-6 rounded-xl border border-slate-200 bg-white px-5 py-4 text-sm leading-6 text-slate-600">The bottom Quality / Service / Trust strip, copyright, developer credit, and floating WhatsApp button are fixed. Add, edit, remove, or reorder the other footer details below, then save to publish.</div>
    <form onSubmit={publish}>
      <fieldset disabled={saving || uploadingLogo} className="min-w-0 space-y-5">
        <Section title="Logo and company description" description="Clear a field to remove its content from the footer." open>
          <div className="grid gap-5 lg:grid-cols-2"><FooterLogoUpload value={draft.brand.logoUrl} alt={draft.brand.logoAlt} onChange={changeLogo} onBusyChange={setUploadingLogo} /><div className="space-y-5"><Field label="Logo description (alt text)" maxLength={160} value={draft.brand.logoAlt} onChange={(logoAlt) => change("brand", { ...draft.brand, logoAlt })} /><Field label="Logo link URL" value={draft.brand.logoHref} onChange={(logoHref) => change("brand", { ...draft.brand, logoHref })} hint="Leave blank to link to the homepage." /></div></div>
          <Field label="Company description" multiline maxLength={2000} value={draft.brand.description} onChange={(description) => change("brand", { ...draft.brand, description })} />
        </Section>
        <Section title="Useful links" description="Manage the section title, link labels, destinations, and display order.">
          <Field label="Useful links heading" maxLength={120} value={draft.headings.usefulLinks} onChange={(usefulLinks) => change("headings", { ...draft.headings, usefulLinks })} />
          <Items title="Link" items={draft.usefulLinks} onChange={(items) => change("usefulLinks", items)} create={() => ({ id: crypto.randomUUID(), label: "", href: "" })}>{(item, update) => <><Field label="Link label" maxLength={160} value={item.label} onChange={(label) => update({ ...item, label })} /><Field label="Link URL" value={item.href} onChange={(href) => update({ ...item, href })} /></>}</Items>
        </Section>
        <Section title="Contact details" description="Add, update, or remove addresses, phone numbers, WhatsApp numbers, and email addresses.">
          <Field label="Contact section heading" maxLength={120} value={draft.headings.contact} onChange={(contact) => change("headings", { ...draft.headings, contact })} />
          <Items title="Contact detail" items={draft.contacts} onChange={(items) => change("contacts", items)} create={() => ({ id: crypto.randomUUID(), text: "", href: "", icon: "location" as const })}>{(item, update) => <><Field label="Display text" multiline maxLength={1000} value={item.text} onChange={(text) => update({ ...item, text })} /><div className="space-y-4"><Field label="Contact link" value={item.href} onChange={(href) => update({ ...item, href })} hint="Examples: /contact, tel:+917065500903, mailto:info@windowking.in, https://wa.me/917065500903" /><IconField value={item.icon} options={CONTACT_ICONS} onChange={(icon) => update({ ...item, icon: icon as typeof item.icon })} /></div></>}</Items>
        </Section>
        <Section title="Subscription section" description="Edit the section text and email form, or hide the form.">
          <Field label="Subscription heading" maxLength={120} value={draft.headings.subscribe} onChange={(subscribe) => change("headings", { ...draft.headings, subscribe })} />
          <Field label="Subscription description" multiline maxLength={1000} value={draft.subscription.description} onChange={(description) => change("subscription", { ...draft.subscription, description })} />
          <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" className="h-4 w-4 accent-[#143c35]" checked={draft.subscription.enabled} onChange={(event) => change("subscription", { ...draft.subscription, enabled: event.target.checked })} />Show email subscription form</label>
          <div className="grid gap-5 lg:grid-cols-2"><Field label="Email placeholder" maxLength={160} value={draft.subscription.placeholder} onChange={(placeholder) => change("subscription", { ...draft.subscription, placeholder })} /><Field label="Subscribe button label" maxLength={80} value={draft.subscription.buttonLabel} onChange={(buttonLabel) => change("subscription", { ...draft.subscription, buttonLabel })} /></div>
          <Field label="Subscription form URL (optional)" value={draft.subscription.actionUrl} onChange={(actionUrl) => change("subscription", { ...draft.subscription, actionUrl })} hint="An HTTPS or site endpoint that accepts a POST form field named email. If blank, visitors are directed to contact you for updates; no subscription is claimed." />
        </Section>
        <Section title="Social links" description="Choose an icon and enter the label and destination for each social account.">
          <Items title="Social link" items={draft.socialLinks} onChange={(items) => change("socialLinks", items)} create={() => ({ id: crypto.randomUUID(), label: "", href: "", icon: "link" as const })}>{(item, update) => <><Field label="Social account label" maxLength={160} value={item.label} onChange={(label) => update({ ...item, label })} /><Field label="Social URL" value={item.href} onChange={(href) => update({ ...item, href })} /><IconField value={item.icon} options={SOCIAL_ICONS} onChange={(icon) => update({ ...item, icon: icon as typeof item.icon })} /></>}</Items>
        </Section>
        <Section title="Location links" description="Manage cities and their link destinations. Remove all items and clear the heading to remove this section.">
          <Field label="Locations heading" maxLength={120} value={draft.headings.locations} onChange={(locations) => change("headings", { ...draft.headings, locations })} />
          <Items title="Location" items={draft.locationLinks} onChange={(items) => change("locationLinks", items)} create={() => ({ id: crypto.randomUUID(), label: "", href: "/contact" })}>{(item, update) => <><Field label="Location name" maxLength={160} value={item.label} onChange={(label) => update({ ...item, label })} /><Field label="Location link URL" value={item.href} onChange={(href) => update({ ...item, href })} /></>}</Items>
        </Section>
        <Section title="What's New messages" description="Create, update, reorder, or delete scrolling announcements. Remove all messages to hide the strip.">
          <Field label="Strip heading" maxLength={120} value={draft.marquee.label} onChange={(label) => change("marquee", { ...draft.marquee, label })} />
          <Items title="Announcement" items={draft.marquee.items} onChange={(items) => change("marquee", { ...draft.marquee, items })} create={() => ({ id: crypto.randomUUID(), text: "" })}>{(item, update) => <div className="lg:col-span-2"><Field label="Announcement text" multiline maxLength={1000} value={item.text} onChange={(text) => update({ ...item, text })} /></div>}</Items>
        </Section>
        <div className="sticky bottom-0 z-20 space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-lg">
          {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800"><p>{error}</p><button type="button" onClick={reload} className="mt-2 underline underline-offset-2">Reload saved content (discards draft)</button></div>}
          {success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">{dirty ? "You have unpublished changes" : "All changes saved"}</p><div className="flex flex-wrap gap-2"><button type="button" onClick={showPreview} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium"><Eye size={16} aria-hidden="true" />Preview</button><button type="button" disabled={!dirty} onClick={() => { setDraft(structuredClone(saved.content)); setPreview(null); setError(""); setSuccess(""); }} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Discard draft</button><button type="submit" disabled={!dirty || saving} className="inline-flex items-center gap-2 rounded-lg bg-[#143c35] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"><Save size={16} aria-hidden="true" />{saving ? "Saving..." : "Save footer"}</button></div></div>
        </div>
      </fieldset>
    </form>
    {preview && <section aria-label="Footer preview" className="mt-8 overflow-hidden rounded-xl border border-slate-200"><h2 className="bg-white p-5 text-lg font-semibold">Footer preview</h2><div className="pointer-events-none" inert><FooterMarquee content={preview.marquee} /><Footer content={preview} /></div></section>}
  </>;
}

export default function AdminFooter() {
  return <AdminWorkspace>{() => <>
    <div className="mb-8 flex flex-wrap items-start justify-between gap-5"><div><p className="mb-4 flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-[#286251]"><PanelsTopLeft size={16} aria-hidden="true" />Website content</p><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Footer</h1><p className="mt-3 text-sm leading-7 text-slate-500">Manage the footer content shown across your website.</p></div><Link href="/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-[#143c35]">View website <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
    <FooterEditor />
  </>}</AdminWorkspace>;
}
