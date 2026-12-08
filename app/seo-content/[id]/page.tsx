import { notFound } from "next/navigation";
import { readSeoState } from "@/lib/seo-store";
import { seoMetadata } from "@/lib/seo-metadata";
import { sanitizeBlogHtml } from "@/lib/blog-content";
import BlogRichContent from "@/components/BlogRichContent";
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
  return <article className="mx-auto max-w-5xl px-5 pb-16 pt-32 sm:px-8 sm:pt-40"><h1 className="mb-8 text-3xl font-black leading-tight text-[#362A71] sm:text-4xl">{page.title}</h1><div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10"><BlogRichContent html={sanitizeBlogHtml(page.content)} /></div></article>;
}
