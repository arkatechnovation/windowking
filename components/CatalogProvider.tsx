"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { type CatalogCategory } from "@/lib/catalog-shared";

const CatalogContext = createContext<CatalogCategory[]>([]);
export const useCatalog = () => useContext(CatalogContext);

export default function CatalogProvider({ children, initialCategories }: { children: ReactNode; initialCategories?: CatalogCategory[] }) {
  const [categories, setCategories] = useState(initialCategories ?? []);
  const pathname = usePathname();
  const initialLoad = useRef(initialCategories !== undefined);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/products", { cache: "no-store", signal: controller.signal });
        if (response.ok) setCategories((await response.json()).categories);
      } catch { /* Retain the last available catalogue. */ }
    }
    if (initialLoad.current) initialLoad.current = false; else void load(); window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [pathname]);
  return <CatalogContext.Provider value={categories}>{children}</CatalogContext.Provider>;
}
