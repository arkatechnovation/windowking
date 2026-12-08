"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

const SeoRoutesContext = createContext<Record<string, string>>({});
export const useSitePathname = () => { const path = usePathname(); return useContext(SeoRoutesContext)[path] || path; };
export default function SeoRoutesProvider({ initialRoutes, children, initialized = true }: { initialRoutes: Record<string, string>; children: ReactNode; initialized?: boolean }) {
  const [routes, setRoutes] = useState(initialRoutes);
  const path = usePathname();
  const initialLoad = useRef(initialized);
  useEffect(() => {
    if (path === "/admin" || path.startsWith("/admin/")) return;
    const controller = new AbortController();
    async function load() {
      try { const response = await fetch("/api/seo/routes", { cache: "no-store", signal: controller.signal }); if (response.ok) setRoutes((await response.json()).routes); }
      catch { /* Keep the last available route mapping. */ }
    }
    if (initialLoad.current) initialLoad.current = false; else void load(); window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [path]);
  return <SeoRoutesContext.Provider value={routes}>{children}</SeoRoutesContext.Provider>;
}
