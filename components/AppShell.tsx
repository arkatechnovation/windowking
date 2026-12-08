"use client";

import { usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import CookieConsent from "@/components/CookieConsent";
import NonHomeBanner from "@/components/NonHomeBanner";
import FloatingWhatsapp from "@/components/FloatingWhatsapp";
import ProjectCategoriesProvider from "@/components/ProjectCategoriesProvider";
import CatalogProvider from "@/components/CatalogProvider";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isVirtualTourPage = pathname === "/virtual-tour";
  const showNonHomeBanner = !pathname.startsWith("/about");

  if (isVirtualTourPage || pathname === "/admin" || pathname.startsWith("/admin/")) {
    return <>{children}</>;
  }

  return (
    <ProjectCategoriesProvider>
      <CatalogProvider>
      <Navbar />
      <main>
        {showNonHomeBanner && <NonHomeBanner />}
        {children}
      </main>
      <SiteFooter />
      <FloatingWhatsapp />
      <CookieConsent />
      </CatalogProvider>
    </ProjectCategoriesProvider>
  );
}
