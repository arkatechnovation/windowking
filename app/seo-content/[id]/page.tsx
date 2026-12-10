import { notFound } from "next/navigation";
import { readSeoState } from "@/lib/seo-store";
import { seoMetadata } from "@/lib/seo-metadata";
import { sanitizeBlogHtml } from "@/lib/blog-content";
import SeoPageLayout from "@/components/SeoPageLayout";
import { cache } from "react";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };
const pageById = cache(async (id: string) => (await readSeoState()).pages.find((page) => page.id === id && page.kind === "custom" && page.published));
export async function generateMetadata({ params }: Props) {
  const page = await pageById((await params).id);
  return page ? seoMetadata(page.sourcePath, { title: { absolute: `${page.title} | Window King` }, description: page.summary }) : {};
}
export default async function SeoContentPage({ params }: Props) {
  const page = await pageById((await params).id);
  if (!page) notFound();
  return <SeoPageLayout title={page.title} html={sanitizeBlogHtml(page.content)} />;
}
