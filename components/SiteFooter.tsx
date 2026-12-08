"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { DEFAULT_FOOTER, type FooterContent } from "@/lib/footer-shared";
import Footer from "./Footer";
import FooterMarquee from "./FooterMarquee";

export default function SiteFooter({ initialContent }: { initialContent?: FooterContent }) {
  const [content, setContent] = useState<FooterContent>(initialContent ?? DEFAULT_FOOTER);
  const pathname = usePathname();
  const initialLoad = useRef(initialContent !== undefined);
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
    if (initialLoad.current) initialLoad.current = false; else void load();
    window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [pathname]);
  return <><FooterMarquee content={content.marquee} /><Footer content={content} /></>;
}
