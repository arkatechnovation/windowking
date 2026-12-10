import "server-only";
import type { Metadata } from "next";
import { cache } from "react";
import { headers } from "next/headers";
import { readSeoState } from "./seo-store";
import type { SeoRecord } from "./seo-shared";
import { seoOrigin } from "./seo-origin";
import { canonicalSeoUrl } from "./canonical-url";

export const seoStateForRequest = cache(() => readSeoState(false));
function apply(page: SeoRecord | undefined, defaults: Metadata): Metadata {
  if (!page?.override || !page.published) return defaults;
  return { ...defaults,
    title: page.metaTitle ? { absolute: page.metaTitle } : page.kind === "custom" ? { absolute: `${page.title} | Window King` } : defaults.title,
    description: page.metaDescription || (page.kind === "custom" ? page.summary : defaults.description),
    keywords: page.metaKeywords.split(",").map((word) => word.trim()).filter(Boolean),
    alternates: page.canonical ? { ...defaults.alternates, canonical: page.canonical } : null,
  };
}
export async function seoMetadata(sourcePath: string, defaults: Metadata): Promise<Metadata> {
  const { pages } = await seoStateForRequest();
  const page = pages.find((page) => page.sourcePath === sourcePath);
  const metadata = apply(page, defaults);
  const canonical = canonicalSeoUrl(page?.canonical || new URL(page?.path || sourcePath, await seoOrigin()).href);
  return { ...metadata, metadataBase: new URL(await seoOrigin()), alternates: { ...metadata.alternates, canonical } };
}
export async function seoMetadataForRequest(defaults: Metadata): Promise<Metadata> {
  const sourcePath = (await headers()).get("x-seo-source");
  return sourcePath ? seoMetadata(sourcePath, defaults) : defaults;
}
