"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import AdminWorkspace from "./AdminWorkspace";
import { useAdminRequest } from "./useAdminRequest";
import { MAX_CLIENTS, type Client, type ClientSettings } from "@/lib/clients-shared";

const buttonClass = "rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-40";

function ClientsEditor() {
  const request = useAdminRequest();
  const [settings, setSettings] = useState<ClientSettings | null>(null);
  const [draft, setDraft] = useState<Client | null>(null);
  const [original, setOriginal] = useState<Client | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const uploadLock = useRef(false);
  const editor = useRef<HTMLFormElement>(null);
  const dirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(original));

  useEffect(() => {
    let active = true;
    request("/api/admin/clients").then((value: ClientSettings) => { if (active) setSettings(value); }).catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const canDiscard = () => !dirty || window.confirm("Discard your unsaved client changes?");
  function open(client?: Client) {
    if (!canDiscard()) return;
    setDraft(client ? { ...client } : { id: crypto.randomUUID(), name: "", logo: "" });
    setOriginal(client ? { ...client } : null); setError(""); setSuccess("");
    window.requestAnimationFrame(() => editor.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function reload() {
    if (!canDiscard()) return;
    setBusy(true); setError(""); setSuccess("");
    try { setSettings(await request("/api/admin/clients")); setDraft(null); setOriginal(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load clients."); }
    finally { setBusy(false); }
  }

  async function publish(clients: Client[]) {
    if (!settings) throw new Error("Load the clients before saving.");
    const saved: ClientSettings = await request("/api/admin/clients", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clients, revision: settings.revision }) });
    setSettings(saved);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !settings || busy) return;
    if (!draft.logo) { setError("Upload a client logo before saving."); return; }
    setBusy(true); setError(""); setSuccess("");
    try {
      const clients = original ? settings.clients.map((client) => client.id === draft.id ? draft : client) : [...settings.clients, draft];
      await publish(clients); setDraft(null); setOriginal(null); setSuccess("Client saved. The logo is now published on the homepage.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save this client."); }
    finally { setBusy(false); }
  }

  async function remove(client: Client) {
    if (!settings || busy || !canDiscard() || !window.confirm(`Delete ${client.name}? This removes its logo from the homepage.`)) return;
    setBusy(true); setError(""); setSuccess("");
    try { await publish(settings.clients.filter((entry) => entry.id !== client.id)); setDraft(null); setOriginal(null); setSuccess("Client deleted."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete this client."); }
    finally { setBusy(false); }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || !draft || busy || uploadLock.current) return;
    setError(""); setSuccess("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) { setError("Choose a PNG, JPG, or WebP logo up to 5 MB."); input.value = ""; return; }
    uploadLock.current = true; setBusy(true);
    try {
      const { imageUrl } = await request("/api/admin/clients/logos", { method: "POST", headers: { "Content-Type": file.type }, body: file });
      setDraft((current) => current ? { ...current, logo: imageUrl } : current);
      setSuccess("Logo uploaded. Save the client to publish it.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to upload this logo."); }
    finally { input.value = ""; uploadLock.current = false; setBusy(false); }
  }

  return <>
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#F85A21]"><Building2 size={16} />Our clientele</p><h1 className="text-3xl font-semibold tracking-tight">Clients</h1><p className="mt-3 text-sm leading-7 text-slate-500">Manage client names and logos. Only logos appear on the homepage; names are for admin reference.</p></div><button type="button" disabled={busy} onClick={reload} className={buttonClass}>Reload saved clients</button></div>
    {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {success && <p role="status" className="mt-6 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-[#362A71]">{success}</p>}
    {!settings ? <p role="status" className="mt-8 text-sm text-slate-500">{error ? "Use Reload saved clients to try again." : "Loading clients..."}</p> : <>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4"><p className="text-sm text-slate-500">{settings.clients.length} client{settings.clients.length === 1 ? "" : "s"}</p><button type="button" disabled={busy || settings.clients.length >= MAX_CLIENTS} onClick={() => open()} className="inline-flex items-center gap-2 rounded-lg bg-[#362A71] px-5 py-3 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40"><Plus size={16} />Add client</button></div>
      {draft && <form ref={editor} onSubmit={save} className="mt-6 max-w-2xl scroll-mt-28 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8"><fieldset disabled={busy} className="min-w-0 space-y-5"><legend className="mb-5 text-xl font-semibold">{original ? "Edit client" : "New client"}</legend>
        <label className="block text-sm font-medium">Client name<input name="name" required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F85A21] focus:ring-2 focus:ring-[#F85A21]/15" /></label>
        <p className="text-xs text-slate-500">This name is not displayed on the homepage.</p>
        <div className="rounded-xl border border-slate-200 p-5"><label htmlFor="client-logo" className="block text-sm font-medium">{draft.logo ? "Replace logo" : "Upload logo"}</label><p className="mt-2 text-xs leading-6 text-slate-500">PNG, JPG, or WebP up to 5 MB and 24 megapixels. Transparent PNG and WebP logos are supported.</p>{draft.logo && <div className="relative mt-4 h-32 w-52 max-w-full overflow-hidden rounded-xl border border-slate-100 bg-white p-4"><Image src={draft.logo} alt="Client logo preview" fill unoptimized className="object-contain p-4" /></div>}<input id="client-logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} className="mt-4 block w-full min-w-0 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#362A71] file:px-4 file:py-2.5 file:text-white" /></div>
        <div className="flex flex-wrap gap-3"><button type="submit" disabled={busy || !dirty || !draft.logo} className="rounded-lg bg-[#362A71] px-5 py-3 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40">{busy ? "Working..." : original ? "Save client" : "Create client"}</button><button type="button" onClick={() => { if (canDiscard()) { setDraft(null); setOriginal(null); setError(""); setSuccess(""); } }} className={buttonClass}>Cancel</button></div>
      </fieldset></form>}
      <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{settings.clients.map((client) => <article key={client.id} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-6"><div className="relative h-32"><Image src={client.logo} alt={`${client.name} logo`} fill unoptimized className="object-contain" /></div><h2 className="mt-5 break-words font-semibold">{client.name}</h2><p className="mt-1 text-xs text-slate-500">Name visible in admin only</p><div className="mt-5 flex gap-4"><button type="button" disabled={busy} onClick={() => open(client)} className="inline-flex items-center gap-2 text-sm font-medium text-[#362A71]"><Pencil size={15} />Edit</button><button type="button" disabled={busy} onClick={() => remove(client)} className="inline-flex items-center gap-2 text-sm font-medium text-red-700"><Trash2 size={15} />Delete</button></div></article>)}</div>
      {!settings.clients.length && <p className="mt-6 rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">No clients yet. Add a client and upload its logo to get started.</p>}
    </>}
  </>;
}

export default function AdminClients() {
  return <AdminWorkspace>{() => <ClientsEditor />}</AdminWorkspace>;
}
