"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import AdminWorkspace from "./AdminWorkspace";
import { useAdminRequest } from "./useAdminRequest";
import { NAVBAR_GROUPS, validateNavbarItems, type NavbarGroup, type NavbarItem, type NavbarPage, type NavbarSettings } from "@/lib/navbar-shared";

type EditorState = NavbarSettings & { pages: NavbarPage[] };
const fieldClass = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F85A21] disabled:opacity-50";
const buttonClass = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-40";

function NavbarEditor() {
  const request = useAdminRequest();
  const [state, setState] = useState<EditorState | null>(null);
  const [items, setItems] = useState<NavbarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const dirty = Boolean(state && JSON.stringify(items) !== JSON.stringify(state.items));

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError(""); setSuccess("");
    try {
      const data: EditorState = await request("/api/admin/navbar", { signal });
      if (!signal?.aborted) { setState(data); setItems(structuredClone(data.items)); }
    } catch (cause) { if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Unable to load navbar settings."); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [request]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function change(id: string, patch: Partial<NavbarItem>) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item)); setSuccess("");
  }
  function move(id: string, offset: number) {
    const current = items.find((item) => item.id === id);
    if (!current) return;
    const groupItems = items.filter((item) => item.group === current.group);
    const sibling = groupItems[groupItems.findIndex((item) => item.id === id) + offset];
    if (!sibling) return;
    const next = [...items];
    const from = next.findIndex((item) => item.id === id); const to = next.findIndex((item) => item.id === sibling.id);
    [next[from], next[to]] = [next[to], next[from]]; setItems(next); setSuccess("");
  }
  async function save(event: FormEvent) {
    event.preventDefault(); if (!state || busy) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const validated = validateNavbarItems(items);
      const saved: NavbarSettings = await request("/api/admin/navbar", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: validated, revision: state.revision }) });
      setState({ ...state, ...saved }); setItems(structuredClone(saved.items));
      setSuccess("Navbar links saved and published. Page headings and URLs are unchanged.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save navbar links."); }
    finally { setBusy(false); }
  }

  return <>
    <div className="mb-8 flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl font-semibold">Navbar</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-500">Add published pages to your website dropdowns. The dropdown display name only changes the menu label; the page title, heading, content and URL stay the same.</p><Link href="/admin/seo" className="mt-3 inline-block text-sm font-semibold text-[#362A71] underline">Create or publish a page in SEO</Link></div><button type="button" disabled={loading || busy} className={buttonClass} onClick={() => { if (!dirty || window.confirm("Discard unsaved navbar changes and reload saved links?")) void load(); }}>Reload saved links</button></div>
    {error && <p role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {success && <p role="status" className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">{success}</p>}
    {loading ? <p role="status" className="p-6 text-sm text-slate-500">Loading navbar settings...</p> : state && <form onSubmit={save}>
      <p className="mb-6 rounded-xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600">Links added here appear above the existing items on desktop and mobile. New links start at the top; use Up and Down to arrange them. Unpublished or deleted pages are automatically hidden from the public navbar.</p>
      <fieldset disabled={busy} className="min-w-0 space-y-6"><legend className="sr-only">Navbar dropdown links</legend>
        {(Object.entries(NAVBAR_GROUPS) as [NavbarGroup, string][]).map(([group, title]) => {
          const links = items.filter((item) => item.group === group);
          return <section key={group} className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"><h2 className="text-lg font-semibold text-[#362A71]">{title}</h2>
            {!links.length && <p className="mt-4 text-sm text-slate-500">No additional pages in this dropdown.</p>}
            <div className="mt-4 space-y-4">{links.map((item, index) => {
              const page = state.pages.find((page) => page.id === item.pageId);
              const unavailable = Boolean(item.pageId && (!page || !page.available || !page.published));
              return <div key={item.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><span className="text-xs font-semibold text-slate-500">Link {index + 1}</span><div className="flex gap-2"><button type="button" className={buttonClass} aria-label={`Move ${item.label || "link"} up`} disabled={index === 0} onClick={() => move(item.id, -1)}>Up</button><button type="button" className={buttonClass} aria-label={`Move ${item.label || "link"} down`} disabled={index === links.length - 1} onClick={() => move(item.id, 1)}>Down</button><button type="button" className={`${buttonClass} text-red-700`} onClick={() => { setItems(items.filter((entry) => entry.id !== item.id)); setSuccess(""); }}>Remove</button></div></div>
                <div className="grid gap-4 lg:grid-cols-2"><label className="text-sm font-medium">Website page<select required value={item.pageId} className={fieldClass} onChange={(event) => { const selected = state.pages.find((page) => page.id === event.target.value); change(item.id, { pageId: event.target.value, ...(!item.label && selected ? { label: selected.title } : {}) }); }}><option value="">Choose a published page</option>{unavailable && <option value={item.pageId}>{page?.title || "Deleted page"} (hidden)</option>}{state.pages.filter((page) => page.available && page.published).map((page) => <option key={page.id} value={page.id}>{page.title} — {page.path}</option>)}</select></label>
                  <label className="text-sm font-medium">Dropdown display name<input required maxLength={100} value={item.label} className={fieldClass} onChange={(event) => change(item.id, { label: event.target.value })} /><span className="mt-2 block text-xs font-normal text-slate-500">Shown only in the navbar dropdown.</span></label>
                  <label className="text-sm font-medium">Dropdown<select value={item.group} className={fieldClass} onChange={(event) => change(item.id, { group: event.target.value as NavbarGroup })}>{Object.entries(NAVBAR_GROUPS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
                  <p className="self-center break-all text-xs leading-6 text-slate-500">Page URL: {page?.path || "Select a page"}{unavailable && <span className="block text-orange-700">This page is hidden from the public navbar. Publish it in SEO or choose another page.</span>}</p>
                </div>
              </div>;
            })}</div>
            <button type="button" className={`${buttonClass} mt-4 text-[#362A71]`} disabled={items.length >= 100} onClick={() => { setItems([{ id: crypto.randomUUID(), group, pageId: "", label: "" }, ...items]); setSuccess(""); }}>Add page to {title}</button>
          </section>;
        })}
        <div className="flex flex-wrap items-center justify-between gap-4"><span className="text-sm text-slate-500">{dirty ? "Unsaved navbar changes" : "All links saved"}</span><button type="submit" disabled={!dirty} className="rounded-lg bg-[#362A71] px-6 py-3 text-sm font-semibold text-white hover:bg-[#F85A21] disabled:opacity-40">{busy ? "Saving..." : "Save navbar"}</button></div>
      </fieldset>
    </form>}
  </>;
}

export default function AdminNavbar() { return <AdminWorkspace>{() => <NavbarEditor />}</AdminWorkspace>; }
