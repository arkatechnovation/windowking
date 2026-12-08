import type { ProjectCategory } from "./projects";

export type ProjectSettings = { project: ProjectCategory; revision: number };
export const MAX_PROJECT_IMAGES = 200;

function text(value: unknown, max: number, label: string, required = true) {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new Error(`Enter ${label} of up to ${max} characters.`);
  return value.trim();
}

export function projectSlug(value: unknown) {
  const slug = text(value, 80, "a category URL slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Use lowercase letters, numbers, and single hyphens in the category URL.");
  return slug;
}

function imageUrl(value: unknown, optional = false) {
  const url = text(value, 500, "an image path", !optional);
  if (!url && optional) return "";
  if (/^\/api\/projects\/images\/[a-f0-9]{24}$/.test(url)) return url;
  if (/^\/images\/[a-zA-Z0-9_./-]+\.(png|jpe?g|webp|avif|gif)$/i.test(url) && !url.includes("..")) return url;
  throw new Error("Choose an uploaded project image or an existing project image.");
}

export function validateProject(value: unknown): ProjectCategory {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid project category.");
  const data = value as Record<string, unknown>;
  if (Object.keys(data).some((key) => !["slug", "title", "navTitle", "description", "image", "images", "stats"].includes(key))) throw new Error("Unsupported category field.");
  if (!Array.isArray(data.images) || data.images.length > MAX_PROJECT_IMAGES) throw new Error(`Each category supports up to ${MAX_PROJECT_IMAGES} images.`);
  const images = data.images.map((value) => imageUrl(value));
  if (new Set(images).size !== images.length) throw new Error("The same image cannot appear twice in one category.");
  const image = imageUrl(data.image, true);
  if (image && !images.includes(image)) throw new Error("Choose a cover from this category's images.");
  if (!Array.isArray(data.stats) || data.stats.length > 10) throw new Error("Use up to 10 category highlights.");
  const stats = data.stats.map((value) => text(value, 80, "a highlight"));
  if (new Set(stats).size !== stats.length) throw new Error("Category highlights must be unique.");
  return { slug: projectSlug(data.slug), title: text(data.title, 160, "a category name"), navTitle: text(data.navTitle, 100, "a navigation label"), description: text(data.description, 2000, "a description", false), image, images, stats };
}
