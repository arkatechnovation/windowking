import type { Metadata } from "next";
import { seoMetadata } from "@/lib/seo-metadata";
import { notFound } from "next/navigation";
import ProductDetailPage from "@/components/ProductDetailPage";
import { publicCatalog } from "@/lib/catalog-store";
import { catalogPageContent } from "@/lib/catalog-shared";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ category: string; product: string }>;
};

async function getProductInfo(category: string, productSlug: string) {
  const categoryContent = (await publicCatalog()).find((entry) => entry.slug === category);
  const product = categoryContent?.products.find((entry) => entry.slug === productSlug);
  return categoryContent && product ? { categoryContent, product, productImage: product.image } : null;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { category, product } = await params;
  const productInfo = await getProductInfo(category, product);

  if (!productInfo) {
    return {};
  }

  return seoMetadata(`/products/${category}/${product}`, {
    title: productInfo.product.title,
    description: productInfo.product.description,
  });
}

export default async function Page({ params }: PageProps) {
  const { category, product } = await params;
  const productInfo = await getProductInfo(category, product);

  if (!productInfo) {
    notFound();
  }

  return (
    <ProductDetailPage
      category={category}
      categoryContent={catalogPageContent(productInfo.categoryContent)}
      catalogProduct={productInfo.product}
      materialLabel={productInfo.categoryContent.material}
      product={productInfo.product}
      productImage={productInfo.productImage}
    />
  );
}
