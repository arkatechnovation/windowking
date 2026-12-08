// app/about/layout.tsx (SEO Optimized)
import { Metadata } from "next";
import { seoMetadataForRequest } from "@/lib/seo-metadata";

const defaultMetadata: Metadata = {
  title: "About Window King | uPVC Glass Window Manufacturer in Puri",
  description: "Learn about WINDOW KING PRIVATE LIMITED, established in 2021 and known in Puri for quality uPVC glass windows and dependable service.",
  alternates: { canonical: "https://windowking.in/about" },
  openGraph: {
    title: "About Window King | Established in 2021",
    description: "Discover WINDOW KING PRIVATE LIMITED, a trusted manufacturer and supplier of uPVC glass windows from Puri.",
    images: ["/og-about.jpg"],
  },
};

export async function generateMetadata() { return seoMetadataForRequest(defaultMetadata); }

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
