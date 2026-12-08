import type { Metadata } from "next"; // Metadata type import karein
import "./globals.css";
import AppShell from "@/components/AppShell";
import { seoMetadataForRequest, seoStateForRequest } from "@/lib/seo-metadata";
import { seoRouteMap } from "@/lib/seo-shared";
import SeoRoutesProvider from "@/components/SeoRoutesProvider";
import { headers } from "next/headers";
import { siteShellData } from "@/lib/site-shell-data";

// SEO ke liye Metadata object
const defaultMetadata: Metadata = {
  title: {
    default: "Window King | Premium Window Solutions",
    template: "%s | Window King",
  },
  description: "WINDOW KING PRIVATE LIMITED, established in 2021 in Puri, manufactures and supplies quality uPVC glass windows with dependable service.",
  keywords: ["uPVC glass windows", "Window King", "WINDOW KING PRIVATE LIMITED", "Puri windows", "window manufacturer"],
  icons: {
    icon: "/window-king-logo.png",
    shortcut: "/window-king-logo.png",
    apple: "/window-king-logo.png",
  },
  openGraph: {
    title: "Window King",
    description: "Established in 2021, WINDOW KING PRIVATE LIMITED is known in Puri for quality uPVC glass windows and dependable service.",
    url: "https://yourwebsite.com", // Apni actual domain yahan daalein
    siteName: "Window King",
    locale: "en_US",
    type: "website",
  },
};

export async function generateMetadata() { return seoMetadataForRequest(defaultMetadata); }

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const source = (await headers()).get("x-seo-source");
  const [routes, shell] = await Promise.all([source ? seoStateForRequest().then((state) => seoRouteMap(state.pages)) : {}, source && source !== "/virtual-tour" ? siteShellData() : null]);
  return (
    <html lang="en">
      <body className="bg-white antialiased"> {/* antialiased se fonts clean dikhte hain */}
        <SeoRoutesProvider initialRoutes={routes} initialized={Boolean(source)}><AppShell initialData={shell}>{children}</AppShell></SeoRoutesProvider>
      </body>
    </html>
  );
}
