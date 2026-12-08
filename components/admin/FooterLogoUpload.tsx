"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2 } from "lucide-react";
import { clearSession, getToken, sessionHeaders } from "./session";
import { prepareImageUpload } from "@/lib/client-image-upload";

export default function FooterLogoUpload({ value, alt, onChange, onBusyChange }: { value: string; alt: string; onChange: (url: string) => void; onBusyChange: (busy: boolean) => void }) {
  const id = useId();
  const router = useRouter();
  const controllerRef = useRef<AbortController | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => controllerRef.current?.abort(), []);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024 || !file.size) {
      setError("Choose a PNG, JPG, or WebP image up to 2 MB.");
      input.value = "";
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    setUploading(true);
    onBusyChange(true);
    try {
      const token = getToken();
      if (!token) { router.replace("/admin"); throw new Error("Please sign in to upload a logo."); }
      const headers = new Headers(sessionHeaders(token));
      const body = await prepareImageUpload(file, controller.signal);
      headers.set("Content-Type", "image/webp");
      const response = await fetch("/api/admin/footer/logo", { method: "POST", headers, body, signal: controller.signal });
      if (response.status === 401) { clearSession(); router.replace("/admin"); throw new Error("Your session has expired. Please sign in again."); }
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to upload the image. Please try again.");
      onChange(data.logoUrl);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to upload the image.");
    } finally {
      input.value = "";
      setUploading(false);
      onBusyChange(false);
    }
  }

  return <div>
    <label htmlFor={id} className="mb-2 block text-sm font-medium">Logo image</label>
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      {value ? <div className="relative mb-4 h-28 rounded-lg border border-slate-100 bg-white"><Image src={value} alt={alt || "Footer logo preview"} fill unoptimized className="object-contain p-3" /></div> : <div className="mb-4 flex h-28 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white text-slate-400"><ImagePlus size={25} aria-hidden="true" /><span className="text-xs">No logo selected</span></div>}
      <input id={id} type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} disabled={uploading} aria-describedby={`${id}-help`} className="block w-full min-w-0 text-xs text-slate-500 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-[#362A71] file:px-4 file:py-2.5 file:text-xs file:font-semibold file:text-white disabled:opacity-50" />
      {value && <button type="button" disabled={uploading} onClick={() => { onChange(""); setError(""); }} className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 disabled:opacity-50"><Trash2 size={14} aria-hidden="true" />Remove logo</button>}
    </div>
    <p id={`${id}-help`} className="mt-2 text-xs leading-5 text-slate-500">PNG, JPG, or WebP, up to 2 MB. Transparent backgrounds are supported. Choose an image, then Save footer to publish it.</p>
    {uploading && <p role="status" className="mt-2 text-sm text-[#362A71]">Uploading logo...</p>}
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
  </div>;
}
