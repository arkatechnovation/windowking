export const SITE_TITLE = "Window King | Premium Window Solutions";
export const SITE_DESCRIPTION = "WINDOW KING PRIVATE LIMITED, established in 2021 in Puri, manufactures and supplies quality uPVC glass windows with dependable service.";
export const SITE_KEYWORDS = "uPVC glass windows, Window King, WINDOW KING PRIVATE LIMITED, Puri windows, window manufacturer";
export const ABOUT_TITLE = "About Window King | uPVC Glass Window Manufacturer in Puri";
export const ABOUT_DESCRIPTION = "Learn about WINDOW KING PRIVATE LIMITED, established in 2021 and known in Puri for quality uPVC glass windows and dependable service.";

export type SeoFields = { path: string; canonical: string; metaTitle: string; metaDescription: string; metaKeywords: string };
export type SeoRecord = SeoFields & { id: string; kind: "existing" | "custom"; sourcePath: string; title: string; content: string; summary: string; published: boolean; override: boolean; aliases: string[]; activation?: { token: string; previous: SeoRecord | null } };
export type SeoPage = SeoRecord & { group: string; available: boolean; saved: boolean };
export type SeoState = { pages: SeoRecord[]; revision: number };
export type SeoAdminState = { pages: SeoPage[]; revision: number };

export function validateSeoFields(value: unknown): SeoFields {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Enter valid SEO fields.");
  const body = value as Record<string, unknown>;
  const text = (key: keyof SeoFields, max: number) => {
    if (typeof body[key] !== "string" || body[key].length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(body[key] as string)) throw new Error(`Invalid ${key} field.`);
    return (body[key] as string).trim();
  };
  if (Object.keys(body).some((key) => !["path", "canonical", "metaTitle", "metaDescription", "metaKeywords"].includes(key))) throw new Error("Unsupported SEO fields.");
  let path = text("path", 250);
  if (!path.startsWith("/")) path = `/${path}`;
  if (path.length > 1) path = path.replace(/\/$/, "");
  if (!/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/.test(path) || /^\/(?:admin|api|_next|__seo|seo-content|images|panoramas)(?:\/|$)/.test(path)) throw new Error("Use a website path with lowercase letters, numbers, and hyphens. System paths are reserved.");
  let canonical = text("canonical", 2048);
  if (canonical) {
    let url: URL;
    try { url = new URL(canonical); } catch { throw new Error("Enter a full HTTP or HTTPS canonical URL, or leave it blank."); }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) throw new Error("Canonical URLs must use HTTP or HTTPS without credentials or fragments.");
    canonical = url.toString();
  }
  return { path, canonical, metaTitle: text("metaTitle", 200), metaDescription: text("metaDescription", 600), metaKeywords: text("metaKeywords", 1000) };
}

export function seoRouteMap(pages: SeoRecord[]): Record<string, string> {
  return Object.fromEntries(pages.filter((page) => page.published).flatMap((page) => [page.path, ...page.aliases, ...(page.kind === "existing" ? [page.sourcePath] : [])].map((path) => [path, page.sourcePath])));
}
