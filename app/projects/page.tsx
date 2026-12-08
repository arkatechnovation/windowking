import type { Metadata } from "next";
import { seoMetadataForRequest } from "@/lib/seo-metadata";
import { ProjectsIndexPage } from "@/components/ProjectsPage";
import { publicProjectCategories } from "@/lib/projects-store";

export const dynamic = "force-dynamic";

export async function generateMetadata() { return seoMetadataForRequest(defaultMetadata); }

const defaultMetadata: Metadata = {
  title: "Projects",
  description:
    "Explore Window King residential, commercial, gallery, and completed projects.",
};

export default async function Page() {
  return <ProjectsIndexPage categories={await publicProjectCategories()} />;
}
