import type { Metadata } from "next";
import { ProjectsIndexPage } from "@/components/ProjectsPage";
import { publicProjectCategories } from "@/lib/projects-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Projects",
  description:
    "Explore Window King residential, commercial, gallery, and completed projects.",
};

export default async function Page() {
  return <ProjectsIndexPage categories={await publicProjectCategories()} />;
}
