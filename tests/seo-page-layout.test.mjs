import { test } from "node:test";
import assert from "node:assert/strict";
import { splitSeoPageContent } from "../lib/seo-page-layout.ts";

const image = '<img src="/api/blogs/images/000000000000000000000001" alt="uPVC window &amp; frame" />';
test("SEO page moves its first image to the sidebar without changing rich text or later images", () => {
  const content = '<p>First paragraph.</p><h2>Window details</h2><p>Second paragraph.</p>';
  const laterImage = '<img src="/api/blogs/images/000000000000000000000002" alt="Second image" />';
  const result = splitSeoPageContent(content + image + laterImage);
  assert.equal(result.imageHtml, image);
  assert.equal(result.contentHtml, content + laterImage);
});
test("SEO page handles images inside paragraphs and keeps intentional spacing", () => {
  const result = splitSeoPageContent(`<p>Before</p><p>${image}</p><p></p><p>After</p>`);
  assert.equal(result.imageHtml, image);
  assert.equal(result.contentHtml, "<p>Before</p><p></p><p>After</p>");
  assert.equal(splitSeoPageContent(`<p>Text ${image} beside image.</p>`).contentHtml, "<p>Text  beside image.</p>");
});
test("text-only SEO pages retain their full content", () => {
  assert.deepEqual(splitSeoPageContent("<p>Page content</p>"), { contentHtml: "<p>Page content</p>", imageHtml: "" });
});
