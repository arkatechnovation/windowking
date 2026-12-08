import type { Metadata } from "next";
import { seoMetadata } from "@/lib/seo-metadata";
import { notFound } from "next/navigation";
import { ProjectCategoryPage } from "@/components/ProjectsPage";
import { publicProjectCategories } from "@/lib/projects-store";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ category: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { category } = await params;
  const project = (await publicProjectCategories()).find((entry) => entry.slug === category);

  if (!project) {
    return {};
  }

  return seoMetadata(`/projects/${category}`, {
    title: project.title,
    description: project.description,
  });
}

export default async function Page({ params }: PageProps) {
  const { category } = await params;
  const project = (await publicProjectCategories()).find((entry) => entry.slug === category);

  if (!project) {
    notFound();
  }

  return <ProjectCategoryPage project={project} />;
}
