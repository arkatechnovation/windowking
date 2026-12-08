import "server-only";
import { cache } from "react";
import { adminDatabase } from "./mongodb";
import { DEFAULT_CATALOG, type CatalogCategory, type CatalogSettings } from "./catalog-shared";
import { assertSeoPathsAvailable } from "./seo-store";

type CatalogRecord = { _id: string; category: CatalogCategory; revision: number; createdAt: Date; updatedAt: Date; updatedBy: string; deleted?: boolean; deletedAt?: Date };

export async function catalogSettings(): Promise<CatalogSettings[]> {
  const db = await adminDatabase();
  const records = await db.collection<CatalogRecord>("product_categories").find().sort({ createdAt: 1, _id: 1 }).toArray();
  const saved = new Map(records.map((row) => [row._id, row]));
  const defaults = DEFAULT_CATALOG.flatMap((category) => {
    const row = saved.get(category.slug);
    return row?.deleted ? [] : [{ category: row?.category || category, revision: row?.revision || 0 }];
  });
  return [...defaults, ...records.filter((row) => !row.deleted && !DEFAULT_CATALOG.some((category) => category.slug === row._id)).map((row) => ({ category: row.category, revision: row.revision }))];
}

export const publicCatalog = cache(async () => {
  try { return (await catalogSettings()).map((row) => row.category); }
  catch (error) { if (!process.env.MONGODB_URI) return DEFAULT_CATALOG; throw error; }
});

export async function createCatalogCategory(category: CatalogCategory, username: string): Promise<CatalogSettings | null> {
  await assertSeoPathsAvailable([`/products/${category.slug}`, ...category.products.map((product) => `/products/${category.slug}/${product.slug}`)]);
  const db = await adminDatabase();
  try {
    const now = new Date();
    const restored = await db.collection<CatalogRecord>("product_categories").findOneAndUpdate({ _id: category.slug, deleted: true }, { $set: { category, deleted: false, updatedAt: now, updatedBy: username }, $unset: { deletedAt: "" }, $inc: { revision: 1 } }, { returnDocument: "after" });
    if (restored) return { category: restored.category, revision: restored.revision };
    if (DEFAULT_CATALOG.some((entry) => entry.slug === category.slug)) return null;
    await db.collection<CatalogRecord>("product_categories").insertOne({ _id: category.slug, category, revision: 1, createdAt: now, updatedAt: now, updatedBy: username });
    return { category, revision: 1 };
  } catch (error) { if ((error as { code?: number }).code === 11000) return null; throw error; }
}

export async function saveCatalogCategory(category: CatalogCategory, revision: number, username: string): Promise<CatalogSettings | null> {
  await assertSeoPathsAvailable([`/products/${category.slug}`, ...category.products.map((product) => `/products/${category.slug}/${product.slug}`)]);
  const db = await adminDatabase();
  try {
    const saved = await db.collection<CatalogRecord>("product_categories").findOneAndUpdate({ _id: category.slug, revision, deleted: { $ne: true } }, { $set: { category, updatedAt: new Date(), updatedBy: username }, $setOnInsert: { createdAt: new Date() }, $inc: { revision: 1 } }, { upsert: revision === 0 && DEFAULT_CATALOG.some((entry) => entry.slug === category.slug), returnDocument: "after" });
    return saved ? { category: saved.category, revision: saved.revision } : null;
  } catch (error) { if ((error as { code?: number }).code === 11000) return null; throw error; }
}

export async function deleteCatalogCategory(slug: string, revision: number, username: string) {
  const db = await adminDatabase();
  const original = DEFAULT_CATALOG.find((category) => category.slug === slug);
  try {
    const now = new Date();
    const saved = await db.collection<CatalogRecord>("product_categories").findOneAndUpdate({ _id: slug, revision, deleted: { $ne: true } }, { $set: { deleted: true, deletedAt: now, updatedAt: now, updatedBy: username }, $setOnInsert: { ...(original ? { category: original } : {}), createdAt: now }, $inc: { revision: 1 } }, { upsert: revision === 0 && Boolean(original), returnDocument: "after" });
    return Boolean(saved);
  } catch (error) { if ((error as { code?: number }).code === 11000) return false; throw error; }
}
