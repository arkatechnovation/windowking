"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { BlogSummary } from "@/lib/blog-shared";

const BlogContext = createContext<BlogSummary[] | null>(null);
export const useBlogs = () => useContext(BlogContext);
export default function BlogProvider({ children, initialPosts }: { children: ReactNode; initialPosts?: BlogSummary[] }) {
  const [posts, setPosts] = useState<BlogSummary[] | null>(initialPosts ?? null);
  const pathname = usePathname();
  const initialLoad = useRef(initialPosts !== undefined);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try { const response = await fetch("/api/blogs", { cache: "no-store", signal: controller.signal }); if (response.ok) setPosts((await response.json()).posts); }
      catch { /* Keep the last available published blogs. */ }
    }
    if (initialLoad.current) initialLoad.current = false; else void load(); window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [pathname]);
  return <BlogContext.Provider value={posts}>{children}</BlogContext.Provider>;
}
