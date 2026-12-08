import "server-only";
import sanitizeHtml from "sanitize-html";
import { DEFAULT_BLOGS, type BlogEntry } from "./blog-shared";

export function sanitizeBlogHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ["p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "strike", "ul", "ol", "li", "blockquote", "a", "span", "mark", "pre", "code", "hr", "img", "table", "thead", "tbody", "tr", "th", "td", "colgroup", "col"],
    allowedAttributes: { "*": ["style"], a: ["href", "target", "rel"], img: ["src", "alt", "title"], ol: ["start"], th: ["colspan", "rowspan", "colwidth"], td: ["colspan", "rowspan", "colwidth"], col: ["span", "width"] },
    allowedSchemes: ["http", "https", "mailto", "tel"], allowProtocolRelative: false,
    allowedStyles: { "*": { "text-align": [/^(left|center|right|justify)$/], color: [/^#[a-f0-9]{3,8}$/i, /^rgb\(\s*\d{1,3},\s*\d{1,3},\s*\d{1,3}\s*\)$/i], "background-color": [/^#[a-f0-9]{3,8}$/i, /^rgb\(\s*\d{1,3},\s*\d{1,3},\s*\d{1,3}\s*\)$/i], "font-size": [/^(14|16|18|20|24|32)px$/], "font-family": [/^(Arial|Georgia|monospace|"?Courier New"?)$/i] } },
    transformTags: { a: (_tag, attributes) => ({ tagName: "a", attribs: { href: attributes.href || "", target: "_blank", rel: "noopener noreferrer" } }) },
    exclusiveFilter: (frame) => frame.tag === "img" && !/^\/api\/blogs\/images\/[a-f0-9]{24}$/.test(frame.attribs.src || ""),
  });
}

export function validateBlogPost(value: unknown): BlogEntry {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Enter valid blog details.");
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !["slug", "title", "publishedOn", "excerpt", "image", "category", "description", "status", "readTime"].includes(key))) throw new Error("Unsupported blog fields.");
  const text = (key: string, max: number) => {
    if (typeof body[key] !== "string" || !body[key].trim() || body[key].length > max) throw new Error(`Enter ${key} of up to ${max} characters.`);
    return (body[key] as string).trim();
  };
  const slug = text("slug", 100);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Use lowercase letters, numbers and hyphens for the URL slug.");
  const publishedOn = text("publishedOn", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedOn) || !Number.isFinite(Date.parse(`${publishedOn}T00:00:00Z`)) || new Date(`${publishedOn}T00:00:00Z`).toISOString().slice(0, 10) !== publishedOn) throw new Error("Choose a valid publication date.");
  const status = body.status;
  if (status !== "draft" && status !== "published") throw new Error("Choose Draft or Published.");
  const image = text("image", 500);
  if (!DEFAULT_BLOGS.some((post) => post.image === image) && !/^\/api\/blogs\/images\/[a-f0-9]{24}$/.test(image)) throw new Error("Upload a cover image before saving.");
  const description = sanitizeBlogHtml(text("description", 100_000));
  const words = sanitizeHtml(description.replace(/<\/(?:p|h[2-4]|li|tr|blockquote|pre)>/g, " "), { allowedTags: [], allowedAttributes: {} }).replace(/&nbsp;/g, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) throw new Error("Write a blog description before saving.");
  return { slug, title: text("title", 200), publishedOn, excerpt: text("excerpt", 600), category: text("category", 80), image, description, status, readTime: `${Math.max(1, Math.ceil(words.length / 200))} min read` };
}
