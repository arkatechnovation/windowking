import { productPages } from "./page-content";
import { getProductImage, slugifyProduct } from "./product-shared";
import type { MarketingPageContent } from "@/components/MarketingPage";

export type CatalogProduct = {
  slug: string; title: string; description: string; shortDescriptionHtml?: string; longDescription?: string; kind: "window" | "door" | "other";
  image: string; images: string[]; diagramImages: string[]; features: string[];
};
export type CatalogCategory = {
  slug: string; title: string; navTitle: string; description: string; material: string; image: string; products: CatalogProduct[];
};
export type CatalogSettings = { category: CatalogCategory; revision: number };

export const DEFAULT_CATALOG: CatalogCategory[] = Object.entries(productPages).map(([slug, page]) => {
  const windows = page.highlights.filter((item) => /window|ventilator|awning/i.test(item.title));
  const doors = page.highlights.filter((item) => /door/i.test(item.title));
  const others = page.highlights.filter((item) => !windows.includes(item) && !doors.includes(item));
  const ordered = [...new Map([...windows, ...doors, ...others].map((item) => [slugifyProduct(item.title), item])).values()];
  return {
    slug, title: page.title, navTitle: page.title, description: page.description, material: slug === "upvc" ? "uPVC" : "Aluminium",
    image: slug === "upvc" ? "/images/home-page-img/quality.png" : "/images/our-masterpieces/masterslide4.png",
    products: ordered.map((item, index) => {
      const productSlug = slugifyProduct(item.title);
      const seed = productSlug.length;
      return { slug: productSlug, title: item.title, description: item.description, kind: windows.includes(item) ? "window" : doors.includes(item) ? "door" : "other", image: getProductImage(index), images: [getProductImage(index), getProductImage(seed + 1), getProductImage(seed + 2), getProductImage(seed + 3)], diagramImages: [getProductImage(seed + 4), getProductImage(seed + 5), getProductImage(seed + 6)], features: ["Custom size support", "Premium finish options", "Reliable installation", "Built for daily performance"] };
    }),
  };
});

export function catalogSlug(value: unknown) {
  if (typeof value !== "string" || value.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) throw new Error("Use lowercase letters, numbers, and single hyphens for URL slugs.");
  return value;
}

function text(value: unknown, max: number, label: string, required = true) {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new Error(`Enter ${label} of up to ${max} characters.`);
  return value.trim();
}

function image(value: unknown, optional = false) {
  const path = text(value, 500, "an image path", !optional);
  if (!path && optional) return "";
  if (/^\/api\/products\/images\/[a-f0-9]{24}$/.test(path) || (/^\/images\/[a-zA-Z0-9_./-]+\.(png|jpe?g|webp|avif|gif)$/i.test(path) && !path.includes(".."))) return path;
  throw new Error("Choose an uploaded product image or an existing catalogue image.");
}

function images(value: unknown, max: number) {
  if (!Array.isArray(value) || value.length > max) throw new Error(`Use up to ${max} images in this section.`);
  return value.map((value) => image(value));
}

function record(value: unknown, keys: string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some((key) => !keys.includes(key))) throw new Error("Invalid catalogue fields.");
  return value as Record<string, unknown>;
}

export function validateCatalogProduct(value: unknown): CatalogProduct {
  const data = record(value, ["slug", "title", "description", "shortDescriptionHtml", "longDescription", "kind", "image", "images", "diagramImages", "features"]);
  if (!["window", "door", "other"].includes(data.kind as string)) throw new Error("Select Window, Door, or Other as the product type.");
  const gallery = images(data.images, 20);
  const cover = image(data.image, true);
  if (cover && !gallery.includes(cover)) throw new Error("Select a cover from the product's gallery.");
  if (!Array.isArray(data.features) || data.features.length > 12) throw new Error("Use up to 12 product features.");
  const features = data.features.map((value) => text(value, 160, "a feature"));
  if (new Set(features).size !== features.length) throw new Error("Product features must be unique.");
  return { slug: catalogSlug(data.slug), title: text(data.title, 160, "a product name"), description: text(data.description, 4000, "a short description", false), ...(data.shortDescriptionHtml ? { shortDescriptionHtml: text(data.shortDescriptionHtml, 20000, "formatted short description", false) } : {}), longDescription: text(data.longDescription ?? "", 20000, "a long description", false), kind: data.kind as CatalogProduct["kind"], image: cover, images: gallery, diagramImages: images(data.diagramImages, 3), features };
}

export function validateCatalogCategory(value: unknown): CatalogCategory {
  const data = record(value, ["slug", "title", "navTitle", "description", "material", "image", "products"]);
  if (!Array.isArray(data.products) || data.products.length > 100) throw new Error("Each category supports up to 100 products.");
  const products = data.products.map(validateCatalogProduct);
  if (new Set(products.map((product) => product.slug)).size !== products.length) throw new Error("Each product needs a unique URL slug within its category.");
  return { slug: catalogSlug(data.slug), title: text(data.title, 160, "a category name"), navTitle: text(data.navTitle, 100, "a navigation label"), description: text(data.description, 2000, "a category description", false), material: text(data.material, 80, "a material label"), image: image(data.image, true), products };
}

export function catalogPageContent(category: CatalogCategory): MarketingPageContent {
  const base = productPages[category.slug] || { eyebrow: "Products", primaryCta: { href: "/contact", label: "Get Product Advice" }, metrics: [], pillars: [], highlights: [] };
  return { ...base, title: category.title, description: category.description, highlights: category.products.map((product) => ({ title: product.title, description: product.description })), metrics: base.metrics.map((metric) => metric.label === "Window Designs" ? { ...metric, value: String(category.products.filter((product) => product.kind === "window").length) } : metric.label === "Door Designs" ? { ...metric, value: String(category.products.filter((product) => product.kind === "door").length) } : metric.label === "Material" ? { ...metric, value: category.material } : metric) };
}

export function productDescriptionHtml(value = "") {
  if (/^<(p|h[2-4]|ul|ol|blockquote|pre|hr|table)\b/i.test(value)) return value;
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replace(/\r?\n/g, "<br>");
}
