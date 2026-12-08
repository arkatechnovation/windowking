"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { clearSession, getToken, sessionHeaders } from "./session";
import { prepareImageUpload } from "@/lib/client-image-upload";

export function useAdminRequest() {
  const router = useRouter();
  return useCallback(async (url: string, init?: RequestInit) => {
    const token = getToken();
    if (!token) { router.replace("/admin"); throw new Error("Please sign in to continue."); }
    const headers = new Headers(init?.headers);
    let body = init?.body;
    if (body instanceof Blob && /^image\/(png|jpeg|webp)$/.test(headers.get("Content-Type") || "")) {
      body = await prepareImageUpload(body, init?.signal ?? undefined);
      headers.set("Content-Type", "image/webp");
    }
    new Headers(sessionHeaders(token)).forEach((value, key) => headers.set(key, value));
    const response = await fetch(url, { ...init, body, headers, cache: "no-store" });
    if (response.status === 401) { clearSession(); router.replace("/admin"); throw new Error("Your session has expired. Please sign in again."); }
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Unable to complete this request.");
    return data;
  }, [router]);
}
