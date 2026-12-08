"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { type ProjectCategory } from "@/lib/projects";

const ProjectCategoriesContext = createContext<ProjectCategory[]>([]);
export const useProjectCategories = () => useContext(ProjectCategoriesContext);

export default function ProjectCategoriesProvider({ children, initialCategories }: { children: ReactNode; initialCategories?: ProjectCategory[] }) {
  const [categories, setCategories] = useState(initialCategories ?? []);
  const pathname = usePathname();
  const initialLoad = useRef(initialCategories !== undefined);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/projects", { cache: "no-store", signal: controller.signal });
        if (response.ok) setCategories((await response.json()).categories);
      } catch { /* Keep the last available categories. */ }
    }
    if (initialLoad.current) initialLoad.current = false; else void load();
    window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [pathname]);
  return <ProjectCategoriesContext.Provider value={categories}>{children}</ProjectCategoriesContext.Provider>;
}
