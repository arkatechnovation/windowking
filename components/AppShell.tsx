"use client";

import { useSitePathname } from "./SeoRoutesProvider";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import CookieConsent from "@/components/CookieConsent";
import NonHomeBanner from "@/components/NonHomeBanner";
import FloatingWhatsapp from "@/components/FloatingWhatsapp";
import ProjectCategoriesProvider from "@/components/ProjectCategoriesProvider";
import CatalogProvider from "@/components/CatalogProvider";
import BlogProvider from "@/components/BlogProvider";
import type { SiteShellData } from "@/lib/site-shell-data";
import { LazyMotion, domAnimation } from "framer-motion";

export default function AppShell({ children, initialData }: { children: React.ReactNode; initialData: SiteShellData | null }) {
  const pathname = useSitePathname();
  const isVirtualTourPage = pathname === "/virtual-tour";
  const isSeoPage = pathname.startsWith("/seo-content/");
  const showNonHomeBanner = !pathname.startsWith("/about") && !pathname.startsWith("/seo-content/") && !pathname.startsWith("/blog/");

  if (isVirtualTourPage || pathname === "/admin" || pathname.startsWith("/admin/")) {
    return <>{children}</>;
  }

  return (
    <LazyMotion features={domAnimation}>
    <ProjectCategoriesProvider initialCategories={initialData?.projects}>
      <CatalogProvider initialCategories={initialData?.catalog}>
      <BlogProvider initialPosts={initialData?.blogs}>
      <Navbar solid={isSeoPage || pathname.startsWith("/blog/")} initialItems={initialData?.navbar} />
      <main>
        {showNonHomeBanner && <NonHomeBanner />}
        {children}
      </main>
      <SiteFooter initialContent={initialData?.footer} />
      <FloatingWhatsapp />
      <CookieConsent />
      </BlogProvider>
      </CatalogProvider>
    </ProjectCategoriesProvider>
    </LazyMotion>
  );
}
