import type { Metadata } from "next";
import { seoMetadataForRequest } from "@/lib/seo-metadata";
import Link from "next/link";
import Image from "@/components/SiteImage";
import { publicCatalog } from "@/lib/catalog-store";

export const dynamic = "force-dynamic";
export async function generateMetadata() { return seoMetadataForRequest(defaultMetadata); }

const defaultMetadata: Metadata = { title: "Products", description: "Explore Window King product categories and window and door systems." };

export default async function ProductsPage() {
  const categories = await publicCatalog();
  return <section className="mx-auto max-w-7xl px-6 py-14"><h1 className="text-4xl font-black uppercase text-[#362A71]">Our Products</h1><div className="mt-10 grid gap-6 md:grid-cols-2">{categories.map((category) => <Link key={category.slug} href={`/products/${category.slug}`} className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm"><div className="relative h-56 bg-gray-50">{category.image && <Image src={category.image} alt={category.title} fill unoptimized={category.image.startsWith("/api/products/images/")} sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />}</div><div className="p-6"><h2 className="text-2xl font-bold text-[#362A71]">{category.title}</h2><p className="mt-3 text-sm leading-7 text-gray-600">{category.description}</p><p className="mt-4 text-sm font-semibold text-[#F85A21]">{category.products.length} products · View category</p></div></Link>)}</div>{!categories.length && <p className="mt-10 text-gray-500">Products will be added soon.</p>}</section>;
}
