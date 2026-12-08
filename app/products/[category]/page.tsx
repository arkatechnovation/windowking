import type { Metadata } from "next";
import { seoMetadata } from "@/lib/seo-metadata";
import { notFound } from "next/navigation";
import MarketingPage from "@/components/MarketingPage";
import { publicCatalog } from "@/lib/catalog-store";
import { catalogPageContent } from "@/lib/catalog-shared";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ category: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { category } = await params;
  const content = (await publicCatalog()).find((entry) => entry.slug === category);

  if (!content) {
    return {};
  }

  return seoMetadata(`/products/${category}`, {
    title: content.title,
    description: content.description,
  });
}

export default async function ProductCategoryPage({ params }: PageProps) {
  const { category } = await params;
  const content = (await publicCatalog()).find((entry) => entry.slug === category);

  if (!content) {
    notFound();
  }

  return <MarketingPage content={catalogPageContent(content)} catalogCategory={content} />;
}
