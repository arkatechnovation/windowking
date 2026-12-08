"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, ChevronLeft, ChevronRight, MapPin, MessagesSquare, RefreshCw } from "lucide-react";
import AdminWorkspace from "./AdminWorkspace";
import { clearSession, getToken, sessionHeaders } from "./session";
import { normalizeMapUrl, type ContactMap, type EnquiryPage } from "@/lib/contact-shared";

function useContactRequest() {
  const router = useRouter();
  return useCallback(async (url: string, init?: RequestInit) => {
    const token = getToken();
    if (!token) { router.replace("/admin"); throw new Error("Please sign in to continue."); }
    const headers = new Headers(init?.headers);
    new Headers(sessionHeaders(token)).forEach((value, key) => headers.set(key, value));
    const response = await fetch(url, { ...init, headers, cache: "no-store" });
    if (response.status === 401) {
      clearSession();
      router.replace("/admin");
      throw new Error("Your session has expired. Please sign in again.");
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Unable to complete this request. Please try again.");
    return data;
  }, [router]);
}

function EnquiriesPanel() {
  const request = useContactRequest();
  const [data, setData] = useState<EnquiryPage | null>(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void request(`/api/admin/contact/enquiries?page=${page}`, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load enquiries."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, page, revision]);

  function reload(nextPage = page) {
    setLoading(true);
    setError("");
    setPage(nextPage);
    setRevision((value) => value + 1);
  }

  return <section aria-labelledby="enquiries-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-6">
      <div><h2 id="enquiries-heading" className="text-lg font-semibold">Website enquiries</h2><p className="mt-1 text-sm text-slate-500">{data ? `${data.total} enquir${data.total === 1 ? "y" : "ies"} received · Newest first` : "Messages submitted through your contact page"}</p></div>
      <button onClick={() => reload()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={15} aria-hidden="true" /> Refresh</button>
    </div>
    {error && <p role="alert" className="m-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {loading ? <p role="status" className="p-10 text-center text-sm text-slate-500">Loading enquiries...</p> : !error && data && <>
      {!data.enquiries.length ? <div className="px-6 py-16 text-center"><MessagesSquare className="mx-auto mb-4 text-slate-300" size={36} aria-hidden="true" /><h3 className="font-semibold">No enquiries yet</h3><p className="mt-2 text-sm text-slate-500">New contact form submissions will appear here.</p></div> : <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <caption className="sr-only">Contact enquiries, newest first</caption>
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500"><tr>{["Received", "Contact", "Requirement", "Message"].map((label) => <th scope="col" key={label} className="px-6 py-4 font-medium">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{data.enquiries.map((entry) => <tr key={entry.id} className="align-top">
            <td className="w-40 px-6 py-5 text-xs leading-6 text-slate-500"><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</time></td>
            <td className="max-w-56 px-6 py-5"><p className="break-words font-semibold">{entry.name}</p><a className="mt-2 block whitespace-nowrap text-[#286251] hover:underline" href={`tel:${entry.phone.replace(/[^+\d]/g, "")}`}>{entry.phone}</a></td>
            <td className="w-48 px-6 py-5 text-slate-600">{entry.requirement}</td>
            <td className="min-w-64 max-w-xl px-6 py-5"><p className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words leading-6 text-slate-600">{entry.message}</p></td>
          </tr>)}</tbody>
        </table>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 px-6 py-4 text-sm text-slate-500"><p>Page {data.page} of {Math.max(1, Math.ceil(data.total / data.pageSize))}</p><div className="flex gap-2"><button disabled={data.page <= 1} onClick={() => reload(data.page - 1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40"><ChevronLeft size={16} aria-hidden="true" /> Previous</button><button disabled={data.page * data.pageSize >= data.total} onClick={() => reload(data.page + 1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40">Next <ChevronRight size={16} aria-hidden="true" /></button></div></div>
    </>}
  </section>;
}

function MapSettingsPanel() {
  const request = useContactRequest();
  const [mapUrl, setMapUrl] = useState("");
  const [saved, setSaved] = useState<ContactMap | null>(null);
  const [preview, setPreview] = useState<ContactMap | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void request('/api/admin/contact/map', { signal: controller.signal })
      .then((result: ContactMap) => {
        if (!controller.signal.aborted) { setSaved(result); setPreview(result); setMapUrl(result.mapUrl); }
      })
      .catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load map settings."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, revision]);

  function showPreview() {
    setError("");
    setSuccess("");
    try { setPreview(normalizeMapUrl(mapUrl)); } catch (cause) { setError((cause as Error).message); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !saved) return;
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      const normalized = normalizeMapUrl(mapUrl);
      const result: ContactMap = await request('/api/admin/contact/map', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapUrl: normalized.mapUrl }) });
      setSaved(result);
      setPreview(result);
      setMapUrl(result.mapUrl);
      setSuccess("Map location saved. Your contact page now uses this location.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save map settings.");
    } finally { setSaving(false); }
  }

  return <section aria-labelledby="map-heading" className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
    <h2 id="map-heading" className="text-lg font-semibold">Google Maps location</h2>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Update the showroom map and directions link on the contact page. Paste a full Google Maps location URL or the embed URL from Share → Embed a map (the iframe src value).</p>
    {loading ? <p role="status" className="mt-8 text-sm text-slate-500">Loading map settings...</p> : <form onSubmit={save} className="mt-7 space-y-5">
      <div><label htmlFor="contact-map-url" className="mb-2 block text-sm font-medium">Google Maps URL</label><textarea id="contact-map-url" required maxLength={8192} rows={4} disabled={!saved || saving} value={mapUrl} onChange={(event) => { setMapUrl(event.target.value); setSuccess(""); }} placeholder="https://www.google.com/maps/embed?pb=..." className="w-full break-all rounded-xl border border-slate-200 p-4 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 disabled:opacity-50" /><p className="mt-2 text-xs leading-5 text-slate-500">Short links such as maps.app.goo.gl must be opened first so you can copy the full location URL. Preview checks your draft; Save publishes it to the contact page.</p></div>
      <div className="flex flex-wrap gap-3"><button type="submit" disabled={!saved || saving} className="rounded-lg bg-[#143c35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#205448] disabled:opacity-50">{saving ? "Saving..." : "Save map location"}</button><button type="button" onClick={showPreview} disabled={!saved || saving} className="rounded-lg border border-slate-200 px-5 py-3 text-sm font-medium disabled:opacity-50">Preview URL</button>{!saved && <button type="button" onClick={() => { setLoading(true); setError(""); setRevision((value) => value + 1); }} className="rounded-lg border border-slate-200 px-5 py-3 text-sm">Retry loading</button>}</div>
    </form>}
    {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800">{error}</p>}
    {success && <p role="status" className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{success}</p>}
    {preview && <div className="mt-8"><p className="mb-3 text-xs font-medium uppercase tracking-wider text-slate-500">Map preview{preview.mapUrl !== saved?.mapUrl ? " · Unsaved draft" : " · Saved location"}</p><iframe title="Contact page map preview" src={preview.mapUrl} className="h-80 w-full rounded-xl border border-slate-200" loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>}
  </section>;
}

export default function AdminContact() {
  const [tab, setTab] = useState<"enquiries" | "map">("enquiries");
  return <AdminWorkspace>{() => <>
    <div className="flex flex-wrap items-start justify-between gap-5"><div><p className="mb-4 text-xs font-medium uppercase tracking-widest text-[#286251]">Contact management</p><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Contact</h1><p className="mt-3 text-sm leading-7 text-slate-500">Manage customer enquiries and your showroom map.</p></div><Link href="/contact" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-[#143c35]">View contact page <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
    <div className="mb-6 mt-9 flex flex-wrap gap-2" aria-label="Contact sections">{([{ id: 'enquiries', label: 'Enquiries', icon: MessagesSquare }, { id: 'map', label: 'Map location', icon: MapPin }] as const).map((item) => <button key={item.id} type="button" aria-pressed={tab === item.id} onClick={() => setTab(item.id)} className={`inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-medium ${tab === item.id ? 'bg-[#143c35] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}><item.icon size={17} aria-hidden="true" />{item.label}</button>)}</div>
    {tab === 'enquiries' ? <EnquiriesPanel /> : <MapSettingsPanel />}
  </>}</AdminWorkspace>;
}
