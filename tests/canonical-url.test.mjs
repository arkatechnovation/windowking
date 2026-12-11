import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalRedirect, canonicalSeoUrl, publicRequestUrl } from "../lib/canonical-url.ts";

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

test("canonical redirects behind TLS use the public host without self redirects", () => {
  const input = "https://127.0.0.1:4001/upvc-windows-in-puri?campaign=AbC";
  const headers = new Headers({ host: "www.windowking.co.in", "x-forwarded-proto": "https" });
  const publicUrl = publicRequestUrl(input, headers);
  assert.equal(publicUrl.href, "https://www.windowking.co.in/upvc-windows-in-puri?campaign=AbC");
  assert.equal(canonicalRedirect(publicUrl, headers.get("host")), null);
  headers.set("host", "windowking.co.in");
  assert.equal(canonicalRedirect(publicRequestUrl(input, headers), headers.get("host")).href, "https://www.windowking.co.in/upvc-windows-in-puri?campaign=AbC");
  headers.set("host", "www.windowking.co.in");
  headers.set("x-forwarded-proto", "http");
  assert.equal(canonicalRedirect(publicRequestUrl(input, headers), headers.get("host")).href, "https://www.windowking.co.in/upvc-windows-in-puri?campaign=AbC");
});

test("unrelated forwarded hosts cannot change local redirect destinations", () => {
  const input = "http://127.0.0.1:3000/Upvc?campaign=AbC";
  const headers = new Headers({ host: "localhost:3000", "x-forwarded-host": "evil.example", "x-forwarded-proto": "https" });
  assert.equal(publicRequestUrl(input, headers).href, input);
  assert.equal(canonicalRedirect(publicRequestUrl(input, headers)).href, "http://127.0.0.1:3000/upvc?campaign=AbC");
});
