"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { projectCategories, type ProjectCategory } from "@/lib/projects";

const ProjectCategoriesContext = createContext<ProjectCategory[]>(projectCategories);
export const useProjectCategories = () => useContext(ProjectCategoriesContext);

export default function ProjectCategoriesProvider({ children }: { children: ReactNode }) {
  const [categories, setCategories] = useState(projectCategories);
  const pathname = usePathname();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/projects", { cache: "no-store", signal: controller.signal });
        if (response.ok) setCategories((await response.json()).categories);
      } catch { /* Keep the last available categories. */ }
    }
    void load();
    window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [pathname]);
  return <ProjectCategoriesContext.Provider value={categories}>{children}</ProjectCategoriesContext.Provider>;
}
