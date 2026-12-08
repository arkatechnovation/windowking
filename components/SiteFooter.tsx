"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { DEFAULT_FOOTER, type FooterContent } from "@/lib/footer-shared";
import Footer from "./Footer";
import FooterMarquee from "./FooterMarquee";

export default function SiteFooter() {
  const [content, setContent] = useState<FooterContent>(DEFAULT_FOOTER);
  const pathname = usePathname();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/footer", { cache: "no-store", signal: controller.signal });
        if (response.ok) setContent((await response.json()).content);
      } catch {
        // Keep the current footer available while the database is unavailable.
      }
    }
    void load();
    window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [pathname]);
  return <><FooterMarquee content={content.marquee} /><Footer content={content} /></>;
}
