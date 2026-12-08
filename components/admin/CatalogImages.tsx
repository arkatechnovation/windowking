"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { Star, Trash2 } from "lucide-react";
import { useAdminRequest } from "./useAdminRequest";

export default function CatalogImages({ title, images, max = 20, cover, onCover, onChange, onBusyChange }: { title: string; images: string[]; max?: number; cover?: string; onCover?: (url: string) => void; onChange: (images: string[], replacement?: { old: string; url: string }) => void; onBusyChange: (value: boolean) => void }) {
  const id = useId();
  const request = useAdminRequest();
  const controller = useRef<AbortController | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => controller.current?.abort(), []);

  async function upload(event: ChangeEvent<HTMLInputElement>, replace?: number) {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    if (!files.length || uploading) return;
    setError("");
    if ((replace === undefined && images.length + files.length > max) || files.some((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024)) {
      setError(`Use PNG, JPG, or WebP files up to 5 MB each, with at most ${max} images in this section.`); input.value = ""; return;
    }
    const abort = new AbortController(); controller.current = abort;
    setUploading(true); onBusyChange(true);
    const next = [...images];
    try {
      for (const file of files) {
        const result: { imageUrl: string } = await request("/api/admin/products/images", { method: "POST", headers: { "Content-Type": file.type }, body: file, signal: abort.signal });
        if (abort.signal.aborted) break;
        const old = replace === undefined ? "" : next[replace];
        if (replace === undefined) next.push(result.imageUrl); else next[replace] = result.imageUrl;
        onChange([...next], old ? { old, url: result.imageUrl } : undefined);
      }
    } catch (cause) { if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : "Image upload failed."); }
    finally { input.value = ""; setUploading(false); onBusyChange(false); }
  }

  return <section className="space-y-4 rounded-xl border border-slate-200 p-5"><h3 className="font-semibold">{title}</h3><p className="text-xs leading-5 text-slate-500">PNG, JPG, or WebP, up to 5 MB each. Save your changes to publish. Maximum {max} image{max === 1 ? "" : "s"}.</p>
    {images.length < max && <div><label htmlFor={id} className="mb-2 block text-sm font-medium">Upload {title.toLowerCase()}</label><input id={id} type="file" multiple={max > 1} accept="image/png,image/jpeg,image/webp" onChange={(event) => upload(event)} disabled={uploading} className="block w-full min-w-0 text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-[#143c35] file:px-4 file:py-2.5 file:font-semibold file:text-white" /></div>}
    {uploading && <p role="status" className="text-sm text-[#143c35]">Uploading images...</p>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{images.map((image, index) => <div key={`${image}-${index}`} className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white"><div className="relative h-36 bg-slate-50"><Image src={image} alt={`${title} ${index + 1}`} fill unoptimized className="object-contain" /></div><div className="space-y-3 p-3">{onCover && <button type="button" onClick={() => onCover(image)} disabled={cover === image} className="inline-flex items-center gap-1.5 text-xs text-[#143c35] disabled:opacity-60"><Star size={14} aria-hidden="true" />{cover === image ? "Cover image" : "Set as cover"}</button>}<label htmlFor={`${id}-${index}`} className="block text-xs font-medium text-slate-500">Replace image {index + 1}</label><input id={`${id}-${index}`} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => upload(event, index)} disabled={uploading} className="block w-full min-w-0 text-[10px] file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-2" /><button type="button" onClick={() => { onChange(images.filter((_, i) => i !== index)); setError(""); }} className="inline-flex items-center gap-1.5 text-xs text-red-700"><Trash2 size={14} aria-hidden="true" />Remove image</button></div></div>)}</div>
  </section>;
}
