"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Package, Pencil, Plus, Save, Trash2 } from "lucide-react";
import AdminWorkspace from "./AdminWorkspace";
import BlogTextEditor from "./BlogTextEditor";
import CatalogImages from "./CatalogImages";
import { useAdminRequest } from "./useAdminRequest";
import ContentSeoEditor from "./ContentSeoEditor";
import { productDescriptionHtml, validateCatalogCategory, validateCatalogProduct, type CatalogCategory, type CatalogProduct, type CatalogSettings } from "@/lib/catalog-shared";
import { slugifyProduct } from "@/lib/product-shared";

const fieldClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F85A21] focus:ring-2 focus:ring-[#F85A21]/15 disabled:opacity-50";
const blankCategory = (): CatalogCategory => ({ slug: "", title: "", navTitle: "", description: "", material: "", image: "", products: [] });
const blankProduct = (): CatalogProduct => ({ slug: "", title: "", description: "", longDescription: "", kind: "window", image: "", images: [], diagramImages: [], features: [] });

function Field({ label, value, onChange, max = 160, lines = false, readOnly = false }: { label: string; value: string; onChange?: (value: string) => void; max?: number; lines?: boolean; readOnly?: boolean }) {
  const id = useId();
  return <div><label htmlFor={id} className="mb-2 block text-sm font-medium">{label}</label>{lines ? <textarea id={id} rows={4} value={value} maxLength={max} onChange={(event) => onChange?.(event.target.value)} className={fieldClass} /> : <input id={id} value={value} maxLength={max} readOnly={readOnly} onChange={(event) => onChange?.(event.target.value)} className={fieldClass} />}</div>;
}

function ProductsEditor() {
  const request = useAdminRequest();
  const editorRef = useRef<HTMLFormElement>(null);
  const [rows, setRows] = useState<CatalogSettings[]>([]);
  const [selected, setSelected] = useState<CatalogSettings | null>(null);
  const [category, setCategory] = useState<CatalogCategory>(blankCategory);
  const [product, setProduct] = useState<CatalogProduct | null>(null);
  const [productSlug, setProductSlug] = useState("");
  const [featureText, setFeatureText] = useState("");
  const [newCategory, setNewCategory] = useState(false);
  const [newProduct, setNewProduct] = useState(false);
  const [mode, setMode] = useState<"category" | "product">("category");
  const [slugEdited, setSlugEdited] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [seoDirty, setSeoDirty] = useState(false);
  const [seoSaving, setSeoSaving] = useState(false);
  const [seoSession, setSeoSession] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [reloadCount, setReloadCount] = useState(0);
  const [confirm, setConfirm] = useState<{ type: "category" | "product"; slug: string; title: string } | null>(null);
  const busy = saving || uploading || seoSaving;
  const originalProduct = selected?.category.products.find((entry) => entry.slug === productSlug);
  const dirty = mode === "category" ? newCategory || Boolean(selected && JSON.stringify(category) !== JSON.stringify(selected.category)) : newProduct || Boolean(product && JSON.stringify(product) !== JSON.stringify(originalProduct));

  useEffect(() => {
    const controller = new AbortController();
    void request("/api/admin/products", { signal: controller.signal }).then((data: { categories: CatalogSettings[] }) => {
      if (controller.signal.aborted) return;
      setRows(data.categories); const first = data.categories[0] || null;
      setSelected(first); setCategory(first ? structuredClone(first.category) : blankCategory());
      setNewCategory(!first); setProduct(null); setMode("category"); setNewProduct(false);
    }).catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load products."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, reloadCount]);

  useEffect(() => {
    if (error || confirm) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [error, confirm]);

  function reload() { if (seoDirty && !window.confirm("Discard unsaved SEO changes and reload the catalogue?")) return; setLoading(true); setError(""); setSuccess(""); setConfirm(null); setReloadCount((value) => value + 1); }
  function canSwitch() { if (dirty || seoDirty) { setError("Save or discard the current content and SEO changes before switching."); return false; } setError(""); setSuccess(""); return true; }
  function choose(row: CatalogSettings) { if (!canSwitch()) return; setSelected(row); setCategory(structuredClone(row.category)); setMode("category"); setProduct(null); setNewCategory(false); setNewProduct(false); setConfirm(null); }
  function accept(saved: CatalogSettings) { setRows((current) => current.some((row) => row.category.slug === saved.category.slug) ? current.map((row) => row.category.slug === saved.category.slug ? saved : row) : [...current, saved]); setSelected(saved); setCategory(structuredClone(saved.category)); setNewCategory(false); }
  function editCategory<K extends keyof CatalogCategory>(key: K, value: CatalogCategory[K]) { setCategory((current) => ({ ...current, [key]: value })); setSuccess(""); }
  function editProduct<K extends keyof CatalogProduct>(key: K, value: CatalogProduct[K]) { setProduct((current) => current ? { ...current, [key]: value } : current); setSuccess(""); }
  function openProduct(item?: CatalogProduct) { if (!canSwitch()) return; setMode("product"); setProduct(item ? structuredClone(item) : blankProduct()); setProductSlug(item?.slug || ""); setFeatureText(item?.features.join("\n") || ""); setNewProduct(!item); setSlugEdited(false); requestAnimationFrame(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })); }
  function discard() { if (seoDirty && !window.confirm("Discard the current content and unsaved SEO changes?")) return; setSeoSession((value) => value + 1); setCategory(selected ? structuredClone(selected.category) : blankCategory()); setMode("category"); setProduct(null); setNewCategory(!selected); setNewProduct(false); setError(""); setSuccess(""); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || confirm) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      let next: CatalogCategory;
      let candidate: CatalogProduct | null = null;
      if (mode === "product") {
        if (!selected || !product) throw new Error("Select a category and product.");
        candidate = validateCatalogProduct(product);
        if (newProduct && selected.category.products.some((entry) => entry.slug === candidate?.slug)) throw new Error("This product URL already exists in this category.");
        if (!newProduct && candidate.slug !== productSlug) throw new Error("Existing product URLs cannot be renamed.");
        next = { ...selected.category, products: newProduct ? [...selected.category.products, candidate] : selected.category.products.map((entry) => entry.slug === productSlug ? candidate! : entry) };
      } else next = validateCatalogCategory(category);
      next = validateCatalogCategory(next);
      const saved: CatalogSettings = newCategory && mode === "category" ? await request("/api/admin/products", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) }) : await request(`/api/admin/products/categories/${selected?.category.slug}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: next, revision: selected?.revision }) });
      accept(saved);
      if (candidate) { setProduct(structuredClone(candidate)); setProductSlug(candidate.slug); setFeatureText(candidate.features.join("\n")); setNewProduct(false); }
      setSuccess(mode === "product" ? "Product saved and published." : "Category saved and published.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save changes."); }
    finally { setSaving(false); }
  }

  async function remove() {
    if (!confirm || !selected || busy) return;
    if (seoDirty) { setError("Save or discard SEO changes before deleting an item."); setConfirm(null); return; }
    setSaving(true); setError(""); setSuccess("");
    try {
      const url = `/api/admin/products/categories/${selected.category.slug}`;
      if (confirm.type === "category") {
        await request(url, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revision: selected.revision }) });
        const remaining = rows.filter((row) => row.category.slug !== selected.category.slug); const first = remaining[0] || null;
        setRows(remaining); setSelected(first); setCategory(first ? structuredClone(first.category) : blankCategory()); setNewCategory(!first);
      } else {
        const next = { ...selected.category, products: selected.category.products.filter((entry) => entry.slug !== confirm.slug) };
        const saved: CatalogSettings = await request(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: next, revision: selected.revision }) });
        accept(saved);
      }
      setMode("category"); setProduct(null); setNewProduct(false); setSuccess(`${confirm.type === "category" ? "Category" : "Product"} “${confirm.title}” deleted.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete this item."); }
    finally { setSaving(false); setConfirm(null); }
  }

  if (loading) return <p role="status" className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading product catalogue...</p>;
  return <>
    {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><p>{error}</p><button disabled={busy} onClick={reload} className="mt-2 underline">Reload saved catalogue (discards draft)</button></div>}
    {success && <p role="status" className="mb-5 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-800">{success}</p>}
    <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-5"><div className="min-w-0 flex-1"><label htmlFor="catalog-category" className="mb-2 block text-sm font-medium">Select category</label><select id="catalog-category" value={selected?.category.slug || ""} disabled={busy || Boolean(confirm) || !rows.length} onChange={(event) => { const row = rows.find((entry) => entry.category.slug === event.target.value); if (row) choose(row); }} className={fieldClass}>{!rows.length && <option value="">No categories yet</option>}{rows.map((row) => <option key={row.category.slug} value={row.category.slug}>{row.category.title}</option>)}</select></div><button disabled={busy || Boolean(confirm)} onClick={() => { if (!canSwitch()) return; setCategory(blankCategory()); setNewCategory(true); setNewProduct(false); setProduct(null); setMode("category"); setSlugEdited(false); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm"><Plus size={16} />New category</button><button disabled={busy || Boolean(confirm) || !selected || newCategory} onClick={() => { if (selected) setConfirm({ type: "category", slug: selected.category.slug, title: selected.category.title }); }} className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 disabled:opacity-40"><Trash2 size={16} />Delete category</button></div>
    {confirm && <section className="mb-6 space-y-4 rounded-xl border border-red-200 bg-red-50 p-5" aria-label="Confirm deletion"><h2 className="font-semibold text-red-900">Delete {confirm.type} “{confirm.title}”?</h2><p className="text-sm leading-6 text-red-800">{confirm.type === "category" ? `This removes the category and all ${selected?.category.products.length || 0} of its products from the website. Their pages will return 404.` : "This removes this product from its category and its public page will return 404. Other products remain unchanged."} Shared image files are kept. Unsaved changes will be discarded.</p><div className="flex gap-3"><button disabled={busy} onClick={remove} className="rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white">{saving ? "Deleting..." : "Confirm delete"}</button><button disabled={busy} onClick={() => setConfirm(null)} className="rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm">Cancel</button></div></section>}
    <form ref={editorRef} onSubmit={save} className="scroll-mt-24"><fieldset disabled={busy || Boolean(confirm)} className="min-w-0 space-y-6">
      {mode === "category" ? <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6"><div className="flex flex-wrap justify-between gap-3"><h2 className="text-lg font-semibold">{newCategory ? "Create category" : "Category details"}</h2>{selected && !newCategory && <Link href={`/products/${selected.category.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-[#362A71]">View category <ArrowUpRight size={16} /></Link>}</div><div className="grid gap-5 lg:grid-cols-2"><Field label="Category name" value={category.title} onChange={(title) => setCategory((current) => ({ ...current, title, ...(newCategory ? { navTitle: title.slice(0, 100) } : {}), slug: newCategory && !slugEdited ? slugifyProduct(title).slice(0, 100).replace(/-$/g, "") : current.slug }))} /><Field label={newCategory ? "URL slug" : "URL slug (fixed)"} value={category.slug} max={100} readOnly={!newCategory} onChange={(slug) => { setSlugEdited(true); editCategory("slug", slug); }} /><Field label="Navigation label" max={100} value={category.navTitle} onChange={(value) => editCategory("navTitle", value)} /><Field label="Material / range label" max={80} value={category.material} onChange={(value) => editCategory("material", value)} /></div><Field label="Category description" value={category.description} max={2000} lines onChange={(value) => editCategory("description", value)} /><CatalogImages title="Category cover" images={category.image ? [category.image] : []} max={1} onChange={(images) => editCategory("image", images[0] || "")} onBusyChange={setUploading} /></section> : product && <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6"><div className="flex flex-wrap justify-between gap-3"><h2 className="text-lg font-semibold">{newProduct ? "Create product" : "Edit product"}</h2>{!newProduct && selected && <Link href={`/products/${selected.category.slug}/${productSlug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-[#362A71]">View product <ArrowUpRight size={16} /></Link>}</div><p className="text-xs text-slate-500">Category: {selected?.category.title}. Existing URLs stay fixed when names change.</p>{!newProduct && <button type="button" onClick={() => setConfirm({ type: "product", slug: productSlug, title: originalProduct?.title || product.title })} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-sm text-red-700"><Trash2 size={15} aria-hidden="true" />Delete product</button>}<div className="grid gap-5 lg:grid-cols-2"><Field label="Product name" value={product.title} onChange={(title) => setProduct((current) => current ? { ...current, title, slug: newProduct && !slugEdited ? slugifyProduct(title).slice(0, 100).replace(/-$/g, "") : current.slug } : current)} /><Field label={newProduct ? "Product URL slug" : "Product URL slug (fixed)"} value={product.slug} max={100} readOnly={!newProduct} onChange={(slug) => { setSlugEdited(true); editProduct("slug", slug); }} /><div><label htmlFor="catalog-kind" className="mb-2 block text-sm font-medium">Product type</label><select id="catalog-kind" value={product.kind} onChange={(event) => editProduct("kind", event.target.value as CatalogProduct["kind"])} className={fieldClass}><option value="window">Window</option><option value="door">Door</option><option value="other">Other</option></select></div></div><div className="space-y-2">
          <p className="text-sm font-medium">Short description</p>
          <BlogTextEditor
            key={"short/" + category.slug + "/" + productSlug}
            label="Short description"
            disabled={busy || Boolean(confirm)}
            initialHtml={product.shortDescriptionHtml || productDescriptionHtml(product.description)}
            onChange={(html, description) => {
              setProduct((current) => current && { ...current, description, shortDescriptionHtml: description.trim() ? html : "" });
              setSuccess("");
            }}
          />
        </div><div className="space-y-2"><p className="text-sm font-medium">Long description</p><BlogTextEditor key={category.slug + "/" + productSlug} label="Long description" disabled={busy || Boolean(confirm)} initialHtml={productDescriptionHtml(product.longDescription)} onChange={(html) => editProduct("longDescription", html === "<p></p>" ? "" : html)} /></div><Field label="Features (one per line, up to 12)" value={featureText} max={2000} lines onChange={(value) => { setFeatureText(value); editProduct("features", value.split("\n").map((line) => line.trim()).filter(Boolean)); }} /><CatalogImages title="Product gallery" images={product.images} cover={product.image} onCover={(image) => editProduct("image", image)} onChange={(images, replacement) => setProduct((current) => current ? { ...current, images, image: replacement && current.image === replacement.old ? replacement.url : images.includes(current.image) ? current.image : images[0] || "" } : current)} onBusyChange={setUploading} /><CatalogImages title="System diagram images" images={product.diagramImages} max={3} onChange={(images) => editProduct("diagramImages", images)} onBusyChange={setUploading} /></section>}
      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-lg"><p className="text-xs text-slate-500">{uploading ? "Uploading images..." : dirty ? "You have unpublished changes" : "All changes saved"}</p><div className="flex gap-2"><button type="button" onClick={discard} disabled={!dirty} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Discard draft</button><button type="submit" disabled={!dirty || busy} className="inline-flex items-center gap-2 rounded-lg bg-[#362A71] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"><Save size={16} />{saving ? "Saving..." : mode === "product" ? "Save product" : newCategory ? "Create category" : "Save category"}</button></div></div>
    </fieldset></form>
    <ContentSeoEditor key={`${seoSession}:${mode}:${selected?.category.slug || "new"}:${mode === "product" ? productSlug || "new" : "category"}`} sourcePath={selected && !newCategory && (mode === "category" || (!newProduct && productSlug)) ? `/products/${selected.category.slug}${mode === "product" ? `/${productSlug}` : ""}` : null} refreshKey={selected?.revision} disabled={busy || Boolean(confirm)} onDirtyChange={setSeoDirty} onBusyChange={setSeoSaving} />
    {selected && !newCategory && <section className="mt-8 overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-semibold">Products in {selected.category.title}</h2><p className="mt-1 text-xs text-slate-500">{selected.category.products.length} products · Select Edit to manage details and images.</p></div><div className="flex flex-wrap gap-2"><button disabled={busy || Boolean(confirm)} onClick={() => { if (!canSwitch()) return; setCategory(structuredClone(selected.category)); setMode("category"); setProduct(null); setNewProduct(false); }} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm">Edit category</button><button disabled={busy || Boolean(confirm) || selected.category.products.length >= 100} onClick={() => openProduct()} className="inline-flex items-center gap-2 rounded-lg bg-[#362A71] px-4 py-2.5 text-sm text-white"><Plus size={16} />Add product</button></div></div><div className="divide-y divide-slate-100">{selected.category.products.map((item) => <div key={item.slug} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="break-words text-sm font-semibold">{item.title}</p><p className="mt-1 break-all text-xs text-slate-500">/products/{selected.category.slug}/{item.slug}</p></div><div className="flex gap-3"><button disabled={busy || Boolean(confirm)} onClick={() => openProduct(item)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs"><Pencil size={14} />Edit</button><button disabled={busy || Boolean(confirm)} onClick={() => setConfirm({ type: "product", slug: item.slug, title: item.title })} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs text-red-700"><Trash2 size={14} />Delete</button></div></div>)}</div>{!selected.category.products.length && <p className="p-8 text-center text-sm text-slate-500">No products yet. Add your first product.</p>}</section>}
  </>;
}

export default function AdminProducts() {
  return <AdminWorkspace>{() => <><p className="mb-4 flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-[#F85A21]"><Package size={16} />Catalogue management</p><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Products</h1><p className="mb-8 mt-3 text-sm leading-7 text-slate-500">Create, edit, and delete products and their categories.</p><ProductsEditor /></>}</AdminWorkspace>;
}
