import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalRedirect, canonicalSeoUrl } from "../lib/canonical-url.ts";

test("domain, HTTPS and page case normalize in one permanent redirect target", () => {
  for (const origin of ["http://windowking.co.in", "https://windowking.co.in", "http://www.windowking.co.in", "https://www.windowking.co.in"]) {
    const target = canonicalRedirect(new URL(`${origin}/Products/Upvc?search=uPVC&code=AbC`));
    assert.equal(target.href, "https://www.windowking.co.in/products/upvc?search=uPVC&code=AbC");
    assert.equal(canonicalRedirect(target), null);
  }
  assert.equal(canonicalRedirect(new URL("https://windowking.co.in" )).href, "https://www.windowking.co.in/");
  assert.equal(canonicalRedirect(new URL("http://localhost:3107/Upvc"), "windowking.co.in").href, "https://www.windowking.co.in/upvc");
});

test("assets and system paths preserve case while still redirecting the domain", () => {
  for (const path of ["/api/products/images/AbC", "/_next/static/AbC.js", "/images/Logo.PNG", "/raw-data/About%20Us.docx", "/admin", "/seo-content/AbC"]) {
    assert.equal(canonicalRedirect(new URL(`http://windowking.co.in${path}`)).href, `https://www.windowking.co.in${path}`);
    assert.equal(canonicalRedirect(new URL(`https://www.windowking.co.in${path}`)), null);
  }
});

test("local development retains its origin and external canonical overrides are preserved", () => {
  assert.equal(canonicalRedirect(new URL("http://localhost:3000/Upvc")).href, "http://localhost:3000/upvc");
  assert.equal(canonicalRedirect(new URL("http://localhost:3000/upvc")), null);
  assert.equal(canonicalSeoUrl("http://windowking.co.in/Upvc"), "https://www.windowking.co.in/upvc");
  assert.equal(canonicalSeoUrl("https://windowking.in/About"), "https://www.windowking.co.in/about");
  assert.equal(canonicalSeoUrl("https://example.com/Original"), "https://example.com/Original");
});
