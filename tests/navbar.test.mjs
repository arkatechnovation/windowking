import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveNavbarItems, validateNavbarItems } from "../lib/navbar-shared.ts";

const link = { id: "link-one", group: "about", pageId: "custom-page-one", label: "Our story" };
const page = { id: link.pageId, title: "Original page heading", path: "/original-url", published: true, available: true };
test("dropdown names stay independent from page titles and URLs", () => {
  const original = structuredClone(page);
  const items = validateNavbarItems([{ ...link, label: "  Menu name only  " }]);
  assert.equal(resolveNavbarItems(items, [page])[0].label, "Menu name only");
  assert.equal(resolveNavbarItems(items, [page])[0].href, "/original-url");
  assert.deepEqual(page, original);
  assert.equal(resolveNavbarItems(items, [{ ...page, path: "/updated-seo-url" }])[0].href, "/updated-seo-url");
});
test("draft, deleted and unavailable pages are hidden without losing saved links", () => {
  assert.deepEqual(resolveNavbarItems([link], [{ ...page, published: false }]), []);
  assert.deepEqual(resolveNavbarItems([link], [{ ...page, available: false }]), []);
  assert.deepEqual(resolveNavbarItems([link], []), []);
  assert.equal(resolveNavbarItems([link], [page]).length, 1);
});
test("navbar validation rejects duplicate targets, unsafe groups and malformed links", () => {
  for (const value of [null, {}, [null], [{ ...link, label: " " }], [{ ...link, group: "__proto__" }], [{ ...link, pageId: "https://evil.example" }], [{ ...link, href: "/other" }], [link, link], [link, { ...link, id: "two" }], [{ ...link, label: "a".repeat(101) }]]) assert.throws(() => validateNavbarItems(value));
  assert.equal(validateNavbarItems([link, { ...link, id: "two", group: "products" }]).length, 2);
});
