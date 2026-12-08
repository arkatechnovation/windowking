import { test } from "node:test";
import assert from "node:assert/strict";
import { searchSiteEntries } from "../lib/site-search.ts";

const entries = [
  { title: "Window guide", href: "/blog/guide", group: "Blog", keywords: "how to choose uPVC sliding windows" },
  { title: "uPVC Sliding Window", href: "/products/upvc/sliding", group: "Product", keywords: "white frame window" },
  { title: "Contact Us", href: "/contact", group: "Page", keywords: "phone showroom location" },
];

test("search ranks product titles above incidental blog keywords", () => {
  assert.equal(searchSiteEntries("upvc sliding", entries)[0].href, "/products/upvc/sliding");
});
test("search accepts words in a different order and normalizes punctuation and case", () => {
  assert.equal(searchSiteEntries("  SLIDING, upvc  ", entries)[0].href, "/products/upvc/sliding");
});
test("empty and unmatched searches have no navigation target", () => {
  for (const query of ["", "   ", "???", "zzznomatch", "sliding showroom"]) assert.deepEqual(searchSiteEntries(query, entries), []);
});
test("search matches page keywords and caps suggestion count", () => {
  assert.equal(searchSiteEntries("phone", entries)[0].href, "/contact");
  assert.equal(searchSiteEntries("window", entries, 1).length, 1);
});
