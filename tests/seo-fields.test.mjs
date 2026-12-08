import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSeoFields, seoRouteMap } from "../lib/seo-shared.ts";

const fields = { path: "/windows-in-puri", canonical: "https://windowking.in/windows-in-puri", metaTitle: "Windows in Puri", metaDescription: "Window and door solutions.", metaKeywords: "windows,puri" };
test("SEO URL validation normalizes local paths and preserves explicit metadata", () => {
  assert.deepEqual(validateSeoFields({ ...fields, path: "windows-in-puri/" }), fields);
  assert.equal(validateSeoFields({ ...fields, path: "/", canonical: "" }).path, "/");
});
test("SEO URL validation blocks traversal, system URLs, external paths and unsafe canonicals", () => {
  for (const path of ["/admin", "/admin/seo", "/api/x", "/images/logo", "/seo-content/id", "/_next/test", "//evil.example", "https://evil.example/path", "/a/../contact", "/a/%2e%2e/contact", "/test?x=1", "/test#hash", "/a\\b"]) assert.throws(() => validateSeoFields({ ...fields, path }));
  for (const canonical of ["javascript:alert(1)", "//example.com/path", "data:text/html,unsafe", "https://user:pass@example.com", "https://example.com/#fragment"]) assert.throws(() => validateSeoFields({ ...fields, canonical }));
});
test("public SEO route maps exclude draft URLs and do not expose page content or meta fields", () => {
  const records = [
    { ...fields, id: "one", kind: "existing", sourcePath: "/contact", path: "/reach-us", aliases: ["/old-contact"], published: true, content: "Private metadata marker" },
    { ...fields, id: "two", kind: "custom", sourcePath: "/seo-content/two", path: "/draft-page", aliases: [], published: false, content: "Draft marker" },
  ];
  assert.deepEqual(seoRouteMap(records), { "/reach-us": "/contact", "/old-contact": "/contact", "/contact": "/contact" });
  assert.doesNotMatch(JSON.stringify(seoRouteMap(records)), /Private|Draft|metaTitle|draft-page|seo-content/);
});
