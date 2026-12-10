// Input is HTML already sanitized by the SEO save/preview endpoints.
// Move only the first image; keep other images and rich content in place.
export function splitSeoPageContent(html: string) {
  const match = /<img\b[^>]*>/i.exec(html);
  if (!match) return { contentHtml: html, imageHtml: "" };
  const before = html.slice(0, match.index);
  const after = html.slice(match.index + match[0].length);
  const paragraph = /<p(?:\s[^>]*)?>\s*$/i.exec(before);
  const contentHtml = paragraph && /^\s*<\/p>/i.test(after)
    ? before.slice(0, paragraph.index) + after.replace(/^\s*<\/p>/i, "")
    : before + after;
  return { contentHtml, imageHtml: match[0] };
}
