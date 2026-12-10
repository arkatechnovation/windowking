import "server-only";
import { adminDatabase } from "./mongodb";
import { seoAdminState } from "./seo-registry";
import { readSeoState } from "./seo-store";
import { resolveNavbarItems, validateNavbarItems, type NavbarItem, type NavbarSettings } from "./navbar-shared";

type NavbarRecord = NavbarSettings & { _id: string; updatedAt: Date; updatedBy: string };
export async function navbarPages() {
  const { pages } = await seoAdminState(await readSeoState(false));
  return pages.map(({ id, title, path, published, available }) => ({ id, title, path, published, available }));
}
export async function navbarSettings(): Promise<NavbarSettings> {
  const db = await adminDatabase();
  const saved = await db.collection<NavbarRecord>("site_navbar").findOne({ _id: "navbar" });
  return saved ? { items: validateNavbarItems(saved.items), revision: saved.revision } : { items: [], revision: 0 };
}

export async function saveNavbar(items: NavbarItem[], revision: number, username: string): Promise<NavbarSettings | null> {
  const db = await adminDatabase();
  try {
    const saved = await db.collection<NavbarRecord>("site_navbar").findOneAndUpdate({ _id: "navbar", revision }, {
      $set: { items, updatedAt: new Date(), updatedBy: username }, $inc: { revision: 1 },
    }, { upsert: revision === 0, returnDocument: "after" });
    return saved ? { items: saved.items, revision: saved.revision } : null;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}

export async function publicNavbarItems() {
  if (!process.env.MONGODB_URI) return [];
  const { items } = await navbarSettings();
  if (!items.length) return [];
  return resolveNavbarItems(items, await navbarPages());
}
