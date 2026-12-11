import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { readFile, writeFile } from "node:fs/promises";
import { MongoClient } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";

test("SEO rewrites stay internal behind a TLS terminating reverse proxy", { timeout: 180_000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  const client = new MongoClient(mongo.getUri());
  const originalConfig = await readFile("tsconfig.json", "utf8");
  const buildDir = `.next/seo-proxy-test-${process.pid}`;
  let server;
  let logs = "";
  try {
    await client.connect();
    const db = client.db("seo_proxy_test");
    const page = { id: "custom-proxy-test", kind: "custom", sourcePath: "/seo-content/custom-proxy-test", path: "/upvc-windows-in-puri", title: "Proxy SEO page", content: "<p>Custom page behind Apache.</p>", summary: "Proxy SEO page", published: true, override: true, aliases: ["/old-proxy-seo-page"], canonical: "", metaTitle: "Proxy SEO title", metaDescription: "Proxy SEO description", metaKeywords: "windows" };
    await db.collection("site_seo").insertOne({ _id: "seo", pages: [page, { ...page, id: "custom-proxy-nested", sourcePath: "/seo-content/custom-proxy-nested", path: "/areas/puri/windows", aliases: [] }, { ...page, id: "existing-contact", kind: "existing", sourcePath: "/contact", path: "/reach-us-proxy", aliases: [] }], revision: 1, routingKey: "a".repeat(64) });
    const socket = createServer(); socket.listen(0, "127.0.0.1"); await once(socket, "listening");
    const port = socket.address().port; await new Promise((resolve) => socket.close(resolve));
    const base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], { env: { ...process.env, MONGODB_URI: mongo.getUri(), MONGODB_DB: "seo_proxy_test", DNS_SERVERS: "", NEXT_BUILD_DIR: buildDir, SITE_URL: "https://www.windowking.co.in" }, stdio: ["ignore", "pipe", "pipe"] });
    server.stdout.on("data", (chunk) => { logs += chunk; }); server.stderr.on("data", (chunk) => { logs += chunk; });
    let ready = false;
    for (let attempt = 0; attempt < 80; attempt++) {
      if (server.exitCode !== null) throw new Error(logs);
      try { if ((await fetch(base + "/api/seo/routes", { signal: AbortSignal.timeout(1500) })).ok) { ready = true; break; } } catch {}
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert.ok(ready, logs);
    const headers = { host: "seo-proxy.example", "x-forwarded-proto": "https" };
    for (const path of [page.path, "/areas/puri/windows", "/reach-us-proxy"]) {
      const response = await fetch(base + path, { headers, redirect: "manual" });
      assert.equal(response.status, 200, `${path} must render in-process: ${logs.slice(-2500)}`);
      const html = await response.text();
      assert.match(html, /<title>Proxy SEO title<\/title>/);
      assert.doesNotMatch(response.headers.get("x-middleware-rewrite") || "", /localhost|127\.0\.0\.1/);
    }
    const publicHeaders = { host: "www.windowking.co.in", "x-forwarded-proto": "https" };
    const publicPage = await fetch(base + page.path, { headers: publicHeaders, redirect: "manual" });
    assert.equal(publicPage.status, 200, "Canonical public host behind TLS must not redirect to itself");
    const alias = await fetch(base + "/old-proxy-seo-page?campaign=AbC", { headers: publicHeaders, redirect: "manual" });
    assert.equal(alias.status, 308);
    assert.equal(new URL(alias.headers.get("location"), "https://www.windowking.co.in").href, "https://www.windowking.co.in/upvc-windows-in-puri?campaign=AbC");
    const flight = await fetch(base + page.path + "?_rsc=proxy-test", { headers: { ...publicHeaders, rsc: "1" } });
    assert.equal(flight.status, 200);
    assert.match(flight.headers.get("content-type"), /text\/x-component/);
    for (const forged of [{}, { "x-seo-source": page.sourcePath, "x-seo-public": page.path, "x-seo-signature": "0".repeat(64) }]) {
      assert.equal((await fetch(base + page.sourcePath, { headers: { ...publicHeaders, ...forged } })).status, 404);
    }
  } finally {
    if (server && server.exitCode === null) { const stopped = once(server, "exit"); server.kill(); await stopped; }
    await client.close(); await mongo.stop();
    // Next automatically adds its isolated build's type paths. Remove only these additions.
    if (!originalConfig.includes(buildDir + "/")) {
      const current = await readFile("tsconfig.json", "utf8");
      let cleaned = current;
      for (const suffix of ["/types/**/*.ts", "/dev/types/**/*.ts"]) {
        const value = JSON.stringify(buildDir + suffix);
        cleaned = cleaned.replace(",\r\n    " + value, "").replace(",\n    " + value, "");
      }
      if (cleaned !== current) await writeFile("tsconfig.json", cleaned);
    }
  }
});
