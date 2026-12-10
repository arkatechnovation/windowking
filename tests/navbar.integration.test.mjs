import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { createHash, randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import sharp from "sharp";
import { JSDOM } from "jsdom";

test("navbar publishing follows SEO pages without changing page content", { timeout: 240_000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  const client = await new MongoClient(mongo.getUri()).connect();
  const db = client.db("navbar_integration");
  const token = randomBytes(32).toString("hex"); const adminId = new ObjectId();
  await db.collection("admins").insertOne({ _id: adminId, username: "navbar-test", passwordHash: "test-fixture" });
  await db.collection("admin_sessions").insertOne({ _id: createHash("sha256").update(token).digest("hex"), adminId, expiresAt: new Date(Date.now() + 600_000) });
  const socket = createServer(); socket.listen(0, "127.0.0.1"); await once(socket, "listening");
  const port = socket.address().port; await new Promise((resolve) => socket.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], { env: { ...process.env, MONGODB_URI: mongo.getUri(), MONGODB_DB: "navbar_integration", DNS_SERVERS: "", NEXT_BUILD_DIR: ".next/navbar-integration", SITE_URL: "https://www.windowking.co.in" }, stdio: ["ignore", "pipe", "pipe"] });
  let logs = ""; server.stdout.on("data", (chunk) => { logs += chunk; }); server.stderr.on("data", (chunk) => { logs += chunk; });
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const json = async (path, options) => {
    const response = await fetch(base + path, options); const body = await response.json(); return { response, body };
  };
  try {
    let ready = false;
    for (let attempt = 0; attempt < 180; attempt++) {
      if (server.exitCode !== null) throw new Error(logs);
      try { if ((await fetch(base + "/api/navbar", { signal: AbortSignal.timeout(1500) })).ok) { ready = true; break; } } catch {}
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    assert.ok(ready, logs);
    assert.equal((await fetch(base + "/api/admin/navbar")).status, 401);
    assert.equal((await fetch(base + "/api/admin/navbar", { method: "PUT", body: "{}" })).status, 401);
    assert.equal((await fetch(base + "/api/admin/navbar", { method: "PUT", headers: { ...headers, "sec-fetch-site": "cross-site" }, body: "{}" })).status, 403);
    const seo = (await json("/api/admin/seo", { headers })).body;
    const imageBytes = await sharp({ create: { width: 600, height: 340, channels: 3, background: "#362a71" } }).png().toBuffer();
    const image = await json("/api/admin/blogs/images", { method: "POST", headers: { ...headers, "Content-Type": "image/png" }, body: imageBytes });
    assert.equal(image.response.status, 201);
    const content = `<p>Original page content.</p><img src="${image.body.imageUrl}" alt="uPVC window detail" /><h2>Product details</h2><p>Second paragraph.</p><img src="${image.body.imageUrl}" alt="Secondary inline detail" />`;
    const fields = { path: "/navbar-test-page", canonical: "", metaTitle: "Original SEO title", metaDescription: "Original description", metaKeywords: "windows" };
    const created = await json("/api/admin/seo", { method: "POST", headers, body: JSON.stringify({ fields, title: "Original page heading", content, published: true, revision: seo.revision }) });
    assert.equal(created.response.status, 201, created.body.message);
    const page = created.body.pages.find((page) => page.id === created.body.savedId);
    const initial = await json("/api/admin/navbar", { headers });
    assert.ok(initial.body.pages.some((entry) => entry.id === page.id));
    const items = ["about", "products", "why", "projects"].map((group) => ({ id: `link-${group}`, group, pageId: page.id, label: `${group} dropdown label` }));
    const put = (body) => json("/api/admin/navbar", { method: "PUT", headers, body: JSON.stringify(body) });
    const saved = await put({ items, revision: initial.body.revision });
    assert.equal(saved.response.status, 200, JSON.stringify(saved.body));
    assert.equal((await put({ items, revision: initial.body.revision })).response.status, 409);
    const published = (await json("/api/navbar")).body;
    assert.equal(published.items.length, 4);
    assert.ok(published.items.every((item) => item.href === fields.path));
    assert.ok(!JSON.stringify(published).includes("Original page content"));
    const rendered = await fetch(base + fields.path);
    assert.equal(rendered.status, 200, logs.slice(-6000));
    const html = await rendered.text();
    assert.match(html, /<h1[^>]*>Original page heading<\/h1>/);
    assert.match(html, /<title>Original SEO title<\/title>/);
    assert.ok(html.includes("Original page content."));
    const document = new JSDOM(html).window.document;
    assert.equal(document.querySelectorAll("h1").length, 1, "The title banner supplies the single page heading");
    const sidebarImage = document.querySelector('aside[aria-label="Page image"] img');
    assert.equal(sidebarImage?.getAttribute("src"), image.body.imageUrl);
    assert.equal(sidebarImage?.getAttribute("alt"), "uPVC window detail");
    assert.equal(document.querySelector('article > div > div img')?.getAttribute("alt"), "Secondary inline detail");
    assert.ok(document.querySelector("article header img"), "The first image is also the title banner background");
    assert.ok(document.querySelector("header.fixed")?.classList.contains("bg-white/95"), "The navbar is solid before scrolling");
    const homeLink = [...document.querySelectorAll("header.fixed nav a")].find((link) => link.textContent.trim() === "Home");
    assert.ok(homeLink?.classList.contains("text-[#362A71]"), "The navbar text has contrast on initial render");
    const unchanged = (await json("/api/admin/seo", { headers })).body.pages.find((entry) => entry.id === page.id);
    for (const key of ["title", "path", "content", "metaTitle"]) assert.equal(unchanged[key], page[key]);
    assert.equal((await put({ items: [...items, { ...items[0], id: "duplicate" }], revision: saved.body.revision })).response.status, 400);
    assert.equal((await put({ items: [{ ...items[0], pageId: "custom-missing" }], revision: saved.body.revision })).response.status, 400);
    const updated = await json("/api/admin/seo", { method: "PUT", headers, body: JSON.stringify({ id: page.id, fields: { ...fields, path: "/navbar-updated-url" }, title: page.title, content: page.content, published: true, revision: created.body.revision }) });
    assert.equal(updated.response.status, 200);
    assert.ok((await json("/api/navbar")).body.items.every((item) => item.href === "/navbar-updated-url"));
    const draft = await json("/api/admin/seo", { method: "PUT", headers, body: JSON.stringify({ id: page.id, fields: { ...fields, path: "/navbar-updated-url" }, title: page.title, content: page.content, published: false, revision: updated.body.revision }) });
    assert.equal(draft.response.status, 200);
    assert.deepEqual((await json("/api/navbar")).body.items, []);
    const deleted = await json("/api/admin/seo", { method: "DELETE", headers, body: JSON.stringify({ id: page.id, revision: draft.body.revision }) });
    assert.equal(deleted.response.status, 200);
    assert.deepEqual((await json("/api/navbar")).body.items, []);
    assert.equal((await put({ items: [], revision: saved.body.revision })).response.status, 200);
    assert.equal((await db.collection("site_navbar").findOne({ _id: "navbar" })).updatedBy, "navbar-test");
    assert.equal((await fetch(base + "/admin/navbar")).status, 200);
  } finally {
    // Stop the isolated server tree on Windows too, then discard only the test DB.
    if (process.platform === "win32") {
      const stop = spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" }); await once(stop, "exit");
    } else server.kill("SIGTERM");
    await client.close(); await mongo.stop();
  }
});
