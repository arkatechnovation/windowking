import type { SeoPage } from "./seo-shared";

export const NAVBAR_GROUPS = { about: "About Us", products: "Products", why: "Why Window King", projects: "Projects" } as const;
export type NavbarGroup = keyof typeof NAVBAR_GROUPS;
export type NavbarItem = { id: string; group: NavbarGroup; pageId: string; label: string };
export type NavbarSettings = { items: NavbarItem[]; revision: number };
export type PublicNavbarItem = NavbarItem & { href: string };
export type NavbarPage = Pick<SeoPage, "id" | "title" | "path" | "published" | "available">;

export function validateNavbarItems(value: unknown): NavbarItem[] {
  if (!Array.isArray(value) || value.length > 100) throw new Error("Add up to 100 navbar links.");
  const ids = new Set<string>();
  const targets = new Set<string>();
  return value.map((input) => {
    if (!input || typeof input !== "object" || Object.keys(input).some((key) => !["id", "group", "pageId", "label"].includes(key))) throw new Error("Invalid navbar link.");
    const { id, group, pageId, label } = input;
    if (typeof id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(id) || ids.has(id)) throw new Error("Each navbar link must have a unique ID.");
    if (typeof group !== "string" || !Object.hasOwn(NAVBAR_GROUPS, group)) throw new Error("Choose a valid dropdown.");
    if (typeof pageId !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(pageId)) throw new Error("Choose a website page.");
    if (typeof label !== "string" || !label.trim() || label.trim().length > 100 || /[\u0000-\u001f\u007f]/.test(label)) throw new Error("Enter a dropdown display name of up to 100 characters.");
    const target = `${group}:${pageId}`;
    if (targets.has(target)) throw new Error("This page is already added to the same dropdown.");
    ids.add(id); targets.add(target);
    return { id, group: group as NavbarGroup, pageId, label: label.trim() };
  });
}

// Resolve stable page IDs at read time so SEO URL changes follow automatically.
export function resolveNavbarItems(items: NavbarItem[], pages: NavbarPage[]): PublicNavbarItem[] {
  return items.flatMap((item) => {
    const page = pages.find((page) => page.id === item.pageId && page.published && page.available);
    return page ? [{ ...item, href: page.path }] : [];
  });
}
