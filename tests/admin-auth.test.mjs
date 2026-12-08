import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { MongoClient } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createHash } from "node:crypto";
import sharp from "sharp";

test("MongoDB admin authentication", { timeout: 240_000 }, async (t) => {
  const mongo = await MongoMemoryServer.create();
  const client = new MongoClient(mongo.getUri());
  await client.connect();
  const db = client.db("admin_auth_test");
  const env = { ...process.env, MONGODB_URI: mongo.getUri(), MONGODB_DB: "admin_auth_test", DNS_SERVERS: "", NODE_ENV: "production" };
  let server;
  let logs = "";
  try {
    const setup = spawn(process.execPath, ["scripts/create-admin.mjs"], { env, stdio: ["pipe", "pipe", "pipe"] });
    let setupOutput = "";
    setup.stdout.on("data", (chunk) => { setupOutput += chunk; });
    setup.stderr.on("data", (chunk) => { setupOutput += chunk; });
    setup.stdin.end("testadmin\n");
    const [setupCode] = await once(setup, "exit");
    assert.equal(setupCode, 0, "Admin provisioning should succeed");
    let password = /Password: (\S+)/.exec(setupOutput)?.[1];
    assert.ok(password, "Setup generates credentials");
    const account = await db.collection("admins").findOne({ username: "testadmin" });
    assert.ok(account.passwordHash.startsWith("scrypt:"));
    assert.notEqual(account.passwordHash, password);

    const socket = createServer();
    socket.listen(0, "127.0.0.1");
    await once(socket, "listening");
    const port = socket.address().port;
    await new Promise((resolve) => socket.close(resolve));
    const base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], { env, stdio: ["ignore", "pipe", "pipe"] });
    server.stdout.on("data", (chunk) => { logs += chunk; });
    server.stderr.on("data", (chunk) => { logs += chunk; });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (server.exitCode !== null) throw new Error(`Next server exited: ${logs}`);
      try { if ((await fetch(`${base}/api/admin/auth`)).ok) { ready = true; break; } } catch {}
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert.ok(ready, `Next server should start: ${logs}`);
    const auth = (username, suppliedPassword) => fetch(`${base}/api/admin/auth`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password: suppliedPassword }),
    });
    const session = (token) => fetch(`${base}/api/admin/session`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    let token;

    await t.test("admin routes exist and unauthenticated requests cannot read identity", async () => {
      const login = await fetch(`${base}/admin`);
      assert.equal(login.status, 200);
      const html = await login.text();
      assert.match(html, /Admin sign in/);
      assert.match(html, /noindex/);
      assert.doesNotMatch(html, /CookieConsent/);
      assert.equal((await fetch(`${base}/admin/dashboard`)).status, 200);
      assert.equal((await session()).status, 401);
      assert.equal((await session("0".repeat(64))).status, 401);
    });

    await t.test("three consecutive failures trigger a persistent 15 minute lock", async () => {
      for (const [username, remaining] of [["testadmin", 2], ["unknown", 1]]) {
        const response = await auth(username, "wrong");
        assert.equal(response.status, 401);
        assert.equal((await response.json()).remaining, remaining);
      }
      const response = await auth("testadmin", "wrong");
      assert.equal(response.status, 429);
      assert.ok(Number(response.headers.get("retry-after")) >= 895);
      const limit = await db.collection("admin_login_limits").findOne({ _id: "admin-login" });
      const deadline = limit.lockedUntil.getTime();
      assert.ok(deadline - Date.now() > 895_000);
      const status = await fetch(`${base}/api/admin/auth`);
      assert.match(status.headers.get("cache-control"), /no-store/);
      assert.ok((await status.json()).retryAfter >= 895);
      assert.equal((await auth("testadmin", password)).status, 429, "Correct password cannot bypass lock");
      const after = await db.collection("admin_login_limits").findOne({ _id: "admin-login" });
      assert.equal(after.lockedUntil.getTime(), deadline, "Repeated attempts do not extend lock");
    });

    await t.test("lock expiry starts a new sequence and successful login resets failures", async () => {
      await db.collection("admin_login_limits").updateOne({ _id: "admin-login" }, { $set: { lockedUntil: new Date(Date.now() - 1000) } });
      assert.equal((await (await auth("testadmin", "wrong")).json()).remaining, 2);
      const response = await auth(" TESTADMIN ", password);
      assert.equal(response.status, 200);
      token = (await response.json()).token;
      assert.match(token, /^[a-f0-9]{64}$/);
      assert.equal(response.headers.get("set-cookie"), null, "No shared login cookie");
      const stored = await db.collection("admin_sessions").findOne({ _id: createHash("sha256").update(token).digest("hex") });
      assert.ok(stored);
      assert.notEqual(stored._id, token);
      const limit = await db.collection("admin_login_limits").findOne({ _id: "admin-login" });
      assert.equal(limit.failures, 0);
      const verified = await session(token);
      assert.equal(verified.status, 200);
      assert.equal((await verified.json()).username, "testadmin");
      assert.equal((await session()).status, 401, "A separate tab without token has no access");
    });

    await t.test("SEO inventory lists current public pages and preserves their default metadata", async () => {
      assert.equal((await fetch(`${base}/api/admin/seo`)).status, 401);
      assert.equal((await fetch(`${base}/admin/seo`)).status, 200);
      const response = await fetch(`${base}/api/admin/seo`, { headers: { Authorization: `Bearer ${token}` } });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control"), /no-store/);
      const state = await response.json();
      const paths = state.pages.map((page) => page.path);
      for (const path of ["/", "/contact", "/virtual-tour", "/about", "/about/profile", "/about/factsheet", "/about/infrastructure", "/about/team", "/about/mentor", "/terms", "/privacy-policy", "/quality", "/innovation", "/service", "/residential", "/commercial", "/gallery", "/products", "/products/upvc", "/products/aluminium", "/products/upvc/upvc-sliding-window", "/projects", "/projects/residential", "/projects/commercial", "/projects/gallery", "/projects/completed", "/blog", "/blog/perfect-window-design-for-every-room"]) assert.ok(paths.includes(path), `SEO inventory should include ${path}`);
      assert.ok(paths.every((path) => !path.startsWith("/admin") && !path.startsWith("/api")));
      assert.equal(new Set(state.pages.map((page) => page.id)).size, state.pages.length);
      assert.equal(state.revision, 0);
      assert.equal(await db.collection("site_seo").countDocuments(), 0);
      for (const path of ["/", "/about/profile", "/contact", "/terms", "/products/upvc", "/blog/perfect-window-design-for-every-room"]) {
        const html = await (await fetch(`${base}${path}`)).text();
        assert.equal(/<title>(.*?)<\/title>/.exec(html)?.[1], state.pages.find((page) => page.path === path).metaTitle, `Default title should match ${path}`);
      }
    });

    await t.test("contact enquiries and map administration require an authenticated session", async () => {
      assert.equal((await fetch(`${base}/admin/contact`)).status, 200);
      for (const path of ["enquiries", "map"]) {
        const response = await fetch(`${base}/api/admin/contact/${path}`);
        assert.equal(response.status, 401);
        assert.match(response.headers.get("cache-control"), /no-store/);
      }
      assert.equal((await fetch(`${base}/api/admin/contact/map`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mapUrl: "https://www.google.com/maps?q=Puri" }) })).status, 401);
      assert.equal((await fetch(`${base}/api/contact/enquiries`)).status, 405, "Public visitors cannot list enquiries");
    });

    const enquiry = { name: "Test Customer", phone: "+91 98765 43210", requirement: "Custom Design", message: "Please quote for four windows.\nThank you." };
    const submitEnquiry = (body) => fetch(`${base}/api/contact/enquiries`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const adminHeaders = () => ({ Authorization: `Bearer ${token}` });

    await t.test("public form submissions persist and appear in the admin inbox", async () => {
      const response = await submitEnquiry({ ...enquiry, name: "  Test Customer  ", _id: "injected", createdAt: "injected" });
      assert.equal(response.status, 201);
      assert.match(response.headers.get("cache-control"), /no-store/);
      assert.deepEqual(Object.keys(await response.json()), ["message"], "Public response does not expose contact data");
      const stored = await db.collection("contact_enquiries").findOne({ name: "Test Customer" });
      assert.ok(stored._id.toHexString());
      assert.ok(stored.createdAt instanceof Date);
      for (const [field, value] of Object.entries(enquiry)) assert.equal(stored[field], value);
      const inbox = await fetch(`${base}/api/admin/contact/enquiries`, { headers: adminHeaders() });
      assert.equal(inbox.status, 200);
      const data = await inbox.json();
      assert.equal(data.total, 1);
      assert.equal(data.enquiries[0].message, enquiry.message);
      assert.equal(data.enquiries[0].phone, enquiry.phone);
      assert.equal(data.enquiries[0].id, stored._id.toHexString());
    });

    await t.test("invalid contact submissions are rejected without saving", async () => {
      const before = await db.collection("contact_enquiries").countDocuments();
      for (const body of [null, {}, { ...enquiry, name: " " }, { ...enquiry, phone: "not-a-number" }, { ...enquiry, requirement: "unknown" }, { ...enquiry, message: "x".repeat(5001) }, { ...enquiry, name: { $ne: null } }]) {
        assert.equal((await submitEnquiry(body)).status, 400);
      }
      assert.equal((await fetch(`${base}/api/contact/enquiries`, { method: "POST", body: "x".repeat(25000) })).status, 400);
      assert.equal(await db.collection("contact_enquiries").countDocuments(), before);
    });

    await t.test("all enquiries remain accessible across pages, newest first", async () => {
      await db.collection("contact_enquiries").insertMany(Array.from({ length: 22 }, (_, i) => ({ ...enquiry, name: `Customer ${i}`, createdAt: new Date(Date.now() + (i + 1) * 1000) })));
      const first = await (await fetch(`${base}/api/admin/contact/enquiries?page=1`, { headers: adminHeaders() })).json();
      const second = await (await fetch(`${base}/api/admin/contact/enquiries?page=2`, { headers: adminHeaders() })).json();
      assert.equal(first.total, 23);
      assert.equal(first.enquiries.length, 20);
      assert.equal(second.enquiries.length, 3);
      assert.equal(first.enquiries[0].name, "Customer 21");
      assert.equal(new Set([...first.enquiries, ...second.enquiries].map((entry) => entry.id)).size, 23);
      assert.equal((await fetch(`${base}/api/admin/contact/enquiries?page=-1`, { headers: adminHeaders() })).status, 400);
    });

    await t.test("map updates persist and public contact settings reflect the saved location", async () => {
      const initial = await fetch(`${base}/api/contact/map`);
      assert.equal(initial.status, 200);
      assert.match((await initial.json()).mapUrl, /^https:\/\/www.google.com\/maps\/embed\?/);
      const writeMap = (mapUrl) => fetch(`${base}/api/admin/contact/map`, { method: "PUT", headers: { ...adminHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ mapUrl }) });
      const saved = await writeMap("https://www.google.com/maps/place/Bhubaneswar/@20.2961,85.8245,12z");
      assert.equal(saved.status, 200);
      const updated = await saved.json();
      assert.equal(updated.mapUrl, "https://www.google.com/maps?q=Bhubaneswar&output=embed");
      assert.match(updated.directionsUrl, /destination=Bhubaneswar/);
      assert.deepEqual(await (await fetch(`${base}/api/contact/map`)).json(), updated);
      assert.deepEqual(await (await fetch(`${base}/api/admin/contact/map`, { headers: adminHeaders() })).json(), updated);
      const stored = await db.collection("contact_settings").findOne({ _id: "google-map" });
      assert.equal(stored.mapUrl, updated.mapUrl);
      assert.equal(stored.updatedBy, "testadmin");
      for (const url of ["javascript:alert(1)", "https://evil.example/maps/embed", "https://www.google.com.evil.example/maps/embed", "http://www.google.com/maps?q=Puri", "https://maps.app.goo.gl/example", '<iframe src="https://www.google.com/maps/embed"></iframe>', "https://user:pass@www.google.com/maps?q=Puri", "https://www.google.com/maps/embed"]) assert.equal((await writeMap(url)).status, 400);
      assert.deepEqual(await (await fetch(`${base}/api/contact/map`)).json(), updated, "Invalid updates do not overwrite saved map");
      const embedded = "https://www.google.com/maps/embed?pb=!2d85.8245!3d20.2961";
      assert.equal((await writeMap(embedded)).status, 200);
      const publicMap = await (await fetch(`${base}/api/contact/map`)).json();
      assert.equal(publicMap.mapUrl, embedded);
      assert.match(publicMap.directionsUrl, /destination=20.2961%2C85.8245/);
    });

    await t.test("public enquiry submission is rate limited", async () => {
      // One submission was already accepted earlier in this test's ten-minute window.
      for (let i = 0; i < 4; i++) assert.equal((await submitEnquiry(enquiry)).status, 201);
      const before = await db.collection("contact_enquiries").countDocuments();
      const limited = await submitEnquiry(enquiry);
      assert.equal(limited.status, 429);
      assert.ok(Number(limited.headers.get("retry-after")) > 0);
      assert.equal(await db.collection("contact_enquiries").countDocuments(), before);
    });

    let footer;
    let originalFooter;
    const writeFooter = (body) => fetch(`${base}/api/admin/footer`, { method: "PUT", headers: { ...adminHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(body) });

    await t.test("footer editing requires login and starts with the existing website content", async () => {
      assert.equal((await fetch(`${base}/admin/footer`)).status, 200);
      assert.equal((await fetch(`${base}/api/admin/footer`)).status, 401);
      assert.equal((await fetch(`${base}/api/admin/footer`, { method: "PUT", body: "{}" })).status, 401);
      const response = await fetch(`${base}/api/admin/footer`, { headers: adminHeaders() });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control"), /no-store/);
      footer = await response.json();
      originalFooter = structuredClone(footer.content);
      assert.equal(footer.revision, 0);
      assert.equal(footer.content.brand.logoUrl, "/windowking.png");
      assert.equal(footer.content.contacts.length, 4);
      const publicResponse = await fetch(`${base}/api/footer`);
      assert.deepEqual(await publicResponse.json(), { content: footer.content }, "Public response excludes editor revision and admin identity");
      assert.equal(await db.collection("site_footer").countDocuments(), 0, "Defaults do not create or overwrite saved data");
    });

    await t.test("footer details can be created, edited and reordered with MongoDB persistence", async () => {
      const content = structuredClone(footer.content);
      content.brand.description = "Updated company description";
      content.headings.contact = "Get in touch";
      content.usefulLinks.push({ id: "new-link", label: "Contact our team", href: "/contact" });
      content.usefulLinks.reverse();
      content.contacts.push({ id: "new-phone", icon: "phone", text: "+91 9000000000", href: "tel:+919000000000" });
      content.subscription.description = "Receive showroom updates";
      content.subscription.placeholder = "Email for updates";
      content.subscription.buttonLabel = "Join newsletter";
      content.subscription.actionUrl = "https://example.com/subscribe";
      content.socialLinks.push({ id: "new-social", label: "LinkedIn account", icon: "linkedin", href: "https://www.linkedin.com/company/example/" });
      content.locationLinks.push({ id: "new-city", label: "Puri", href: "/contact" });
      content.marquee.label = "News";
      content.marquee.items.push({ id: "new-announcement", text: "Visit our showroom this weekend." });
      const response = await writeFooter({ content, revision: footer.revision });
      assert.equal(response.status, 200);
      footer = await response.json();
      assert.equal(footer.revision, 1);
      assert.deepEqual(footer.content, content);
      assert.deepEqual(await (await fetch(`${base}/api/footer`)).json(), { content });
      const stored = await db.collection("site_footer").findOne({ _id: "footer" });
      assert.deepEqual(stored.content, content);
      assert.equal(stored.updatedBy, "testadmin");
      assert.ok(stored.updatedAt instanceof Date);
      assert.equal(footer.content.usefulLinks[0].id, "new-link");
    });

    await t.test("invalid links and protected screenshot fields cannot be published", async () => {
      for (const mutate of [
        (content) => { content.copyright = "Changed copyright"; },
        (content) => { content.developerCredit = "Changed developer"; },
        (content) => { content.tagline = "Changed slogan"; },
        (content) => { content.floatingWhatsapp = "https://example.com"; },
        (content) => { content.usefulLinks[0].href = "javascript:alert(1)"; },
        (content) => { content.brand.logoUrl = "data:image/svg+xml,example"; },
        (content) => { content.socialLinks[0].href = "//evil.example"; },
        (content) => { content.subscription.actionUrl = "mailto:example@example.com"; },
        (content) => { content.contacts[0].icon = "unrecognised"; },
        (content) => { content.usefulLinks.push(content.usefulLinks[0]); },
      ]) {
        const content = structuredClone(footer.content);
        mutate(content);
        assert.equal((await writeFooter({ content, revision: footer.revision })).status, 400);
      }
      assert.deepEqual(await (await fetch(`${base}/api/footer`)).json(), { content: footer.content }, "Rejected updates leave published content intact");
    });

    const uploadLogo = (body, type = "image/png", authorized = true) => fetch(`${base}/api/admin/footer/logo`, {
      method: "POST", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": type }, body,
    });

    await t.test("logo upload requires authentication and rejects invalid or oversized files", async () => {
      const before = await db.collection("footer_images").countDocuments();
      assert.equal((await uploadLogo("file", "image/png", false)).status, 401);
      assert.equal((await uploadLogo("<svg></svg>", "image/svg+xml")).status, 400);
      assert.equal((await uploadLogo("<svg></svg>", "image/png")).status, 400, "Spoofed MIME type is rejected");
      assert.equal((await uploadLogo("not an image", "image/png")).status, 400);
      assert.equal((await uploadLogo(Buffer.alloc(0))).status, 400);
      assert.equal((await uploadLogo(Buffer.alloc(2 * 1024 * 1024 + 1))).status, 413);
      assert.equal(await db.collection("footer_images").countDocuments(), before);
      assert.equal((await fetch(`${base}/api/footer/logo/invalid`)).status, 404);
      assert.equal((await fetch(`${base}/api/footer/logo/000000000000000000000000`)).status, 404);
    });

    await t.test("uploaded logos preserve transparency, persist in MongoDB and publish only when saved", async () => {
      const png = await sharp({ create: { width: 32, height: 16, channels: 4, background: { r: 0, g: 100, b: 60, alpha: 0.5 } } }).png().toBuffer();
      const response = await uploadLogo(png);
      assert.equal(response.status, 201);
      const { logoUrl } = await response.json();
      assert.match(logoUrl, /^\/api\/footer\/logo\/[a-f0-9]{24}$/);
      const publishedBeforeSave = await (await fetch(`${base}/api/footer`)).json();
      assert.equal(publishedBeforeSave.content.brand.logoUrl, footer.content.brand.logoUrl, "Upload alone does not publish the logo");
      const image = await fetch(`${base}${logoUrl}`);
      assert.equal(image.status, 200, "Visitors can read uploaded logos without an admin session");
      assert.equal(image.headers.get("content-type"), "image/webp");
      assert.equal(image.headers.get("x-content-type-options"), "nosniff");
      const bytes = Buffer.from(await image.arrayBuffer());
      const metadata = await sharp(bytes).metadata();
      assert.equal(metadata.width, 32);
      assert.equal(metadata.height, 16);
      assert.equal(metadata.hasAlpha, true);
      assert.equal(metadata.format, "webp");
      const stored = await db.collection("footer_images").findOne({ createdBy: "testadmin" });
      assert.equal(stored.contentType, "image/webp");
      assert.deepEqual(Buffer.from(stored.data.value()), bytes);
      const content = structuredClone(footer.content);
      content.brand.logoUrl = logoUrl;
      const saved = await writeFooter({ content, revision: footer.revision });
      assert.equal(saved.status, 200);
      footer = await saved.json();
      assert.equal((await (await fetch(`${base}/api/footer`)).json()).content.brand.logoUrl, logoUrl);
    });

    await t.test("JPEG and WebP logos upload successfully and large dimensions are bounded", async () => {
      const baseImage = sharp({ create: { width: 1800, height: 900, channels: 3, background: "white" } });
      for (const [body, type] of [[await baseImage.clone().jpeg().toBuffer(), "image/jpeg"], [await baseImage.clone().webp().toBuffer(), "image/webp"]]) {
        const response = await uploadLogo(body, type);
        assert.equal(response.status, 201);
        const { logoUrl } = await response.json();
        const bytes = Buffer.from(await (await fetch(`${base}${logoUrl}`)).arrayBuffer());
        const metadata = await sharp(bytes).metadata();
        assert.equal(metadata.width, 1600);
        assert.equal(metadata.height, 800);
      }
    });

    await t.test("stale footer drafts cannot overwrite a newer save", async () => {
      const stale = structuredClone(footer);
      const content = structuredClone(footer.content);
      content.brand.description = "Latest company description";
      const response = await writeFooter({ content, revision: footer.revision });
      assert.equal(response.status, 200);
      footer = await response.json();
      assert.equal((await writeFooter(stale)).status, 409);
      assert.equal((await writeFooter({ content: originalFooter, revision: 0 })).status, 409, "Concurrent first saves also cannot overwrite content");
      assert.deepEqual(await (await fetch(`${base}/api/footer`)).json(), { content });
    });

    await t.test("removing footer details persists empty sections instead of restoring defaults", async () => {
      const content = structuredClone(footer.content);
      content.brand = { logoUrl: "", logoAlt: "", logoHref: "", description: "" };
      content.headings = { usefulLinks: "", contact: "", subscribe: "", locations: "" };
      content.usefulLinks = [];
      content.contacts = [];
      content.socialLinks = [];
      content.locationLinks = [];
      content.subscription = { enabled: false, description: "", placeholder: "", buttonLabel: "", actionUrl: "" };
      content.marquee = { label: "", items: [] };
      const response = await writeFooter({ content, revision: footer.revision });
      assert.equal(response.status, 200);
      footer = await response.json();
      assert.deepEqual(await (await fetch(`${base}/api/footer`)).json(), { content });
      assert.deepEqual((await (await fetch(`${base}/api/admin/footer`, { headers: adminHeaders() })).json()).content, content);
      const html = await (await fetch(`${base}/`)).text();
      assert.match(html, />Quality<\/span>/);
      assert.match(html, />Service<\/span>/);
      assert.match(html, />Trust<\/span>/);
      assert.match(html, /2026\. Window King Private Limited\. All Rights Reserved\./);
      assert.match(html, /Designed &amp; Developed by Arka Technovation Pvt\. Ltd\./);
      assert.match(html, /aria-label="Chat on WhatsApp"/);
    });

    const createProject = (project) => fetch(`${base}/api/admin/projects`, { method: "POST", headers: { ...adminHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(project) });
    const saveProject = (settings, slug = settings.project.slug) => fetch(`${base}/api/admin/projects/categories/${slug}`, { method: "PUT", headers: { ...adminHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(settings) });
    const uploadProject = (body, type = "image/png", authorized = true) => fetch(`${base}/api/admin/projects/images`, { method: "POST", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": type }, body });
    let originalProjects;
    let customProject;
    let newProjectImage;

    await t.test("projects administration requires login and preserves existing categories and metadata", async () => {
      assert.equal((await fetch(`${base}/admin/projects`)).status, 200);
      assert.equal((await fetch(`${base}/api/admin/projects`)).status, 401);
      assert.equal((await fetch(`${base}/api/admin/projects`, { method: "POST", body: "{}" })).status, 401);
      assert.equal((await fetch(`${base}/api/admin/projects/categories/residential`, { method: "PUT", body: "{}" })).status, 401);
      const response = await fetch(`${base}/api/admin/projects`, { headers: adminHeaders() });
      originalProjects = (await response.json()).categories;
      assert.equal(originalProjects.length, 4);
      assert.deepEqual(originalProjects.map((row) => row.project.slug), ["residential", "commercial", "gallery", "completed"]);
      assert.equal(await db.collection("project_categories").countDocuments(), 0);
      const residential = await fetch(`${base}/projects/residential`);
      assert.equal(residential.status, 200);
      const html = await residential.text();
      assert.match(html, /<title>Residential Projects \| Window King<\/title>/);
      assert.ok(html.includes(originalProjects[0].project.description));
    });

    await t.test("new project categories publish immediately without rebuilding and cannot replace existing URLs", async () => {
      const project = { slug: "hospitality", title: "Hospitality Projects", navTitle: "Hospitality", description: "Window installations for hospitality spaces.", image: "", images: [], stats: ["Hotels"] };
      const created = await createProject(project);
      assert.equal(created.status, 201);
      customProject = await created.json();
      assert.equal(customProject.revision, 1);
      assert.equal((await createProject(project)).status, 409);
      assert.equal((await createProject({ ...project, slug: "residential" })).status, 409);
      assert.equal((await createProject({ ...project, slug: "../bad" })).status, 400);
      const publicProjects = await (await fetch(`${base}/api/projects`)).json();
      assert.equal(publicProjects.categories.length, 5);
      assert.deepEqual(publicProjects.categories[4], project);
      const page = await fetch(`${base}/projects/hospitality`);
      assert.equal(page.status, 200);
      assert.match(await page.text(), /<title>Hospitality Projects \| Window King<\/title>/);
      const index = await (await fetch(`${base}/projects`)).text();
      assert.match(index, /href="\/projects\/hospitality"/);
    });

    await t.test("project uploads validate content and image size before storing files", async () => {
      assert.equal((await uploadProject("file", "image/png", false)).status, 401);
      assert.equal((await uploadProject("<svg></svg>")).status, 400);
      assert.equal((await uploadProject(Buffer.alloc(5 * 1024 * 1024 + 1))).status, 413);
      assert.equal(await db.collection("project_images").countDocuments(), 0);
      const image = await sharp({ create: { width: 32, height: 24, channels: 3, background: "green" } }).png().toBuffer();
      const first = await uploadProject(image);
      const second = await uploadProject(image);
      assert.equal(first.status, 201);
      assert.equal(second.status, 201);
      newProjectImage = (await first.json()).imageUrl;
      const secondImage = (await second.json()).imageUrl;
      assert.match(newProjectImage, /^\/api\/projects\/images\/[a-f0-9]{24}$/);
      const file = await fetch(`${base}${newProjectImage}`);
      assert.equal(file.status, 200);
      assert.equal(file.headers.get("content-type"), "image/webp");
      assert.equal((await sharp(Buffer.from(await file.arrayBuffer())).metadata()).width, 32);
      const beforeSave = (await (await fetch(`${base}/api/projects`)).json()).categories.find((entry) => entry.slug === "hospitality");
      assert.equal(beforeSave.images.length, 0, "Uploads stay in draft until the category is saved");
      const project = { ...customProject.project, images: [...originalProjects[0].project.images, newProjectImage, secondImage], image: newProjectImage };
      const saved = await saveProject({ project, revision: customProject.revision });
      assert.equal(saved.status, 200);
      customProject = await saved.json();
      const html = await (await fetch(`${base}/projects/hospitality`)).text();
      assert.match(html, /alt="Hospitality Projects image 8"/);
      assert.ok(html.includes(newProjectImage));
      assert.ok(html.includes(secondImage));
    });

    await t.test("previous images can be replaced or removed only within the selected category", async () => {
      const project = structuredClone(originalProjects[0].project);
      const removed = project.images[0];
      project.images = [newProjectImage, ...project.images.slice(2)];
      project.image = newProjectImage;
      const response = await saveProject({ project, revision: 0 });
      assert.equal(response.status, 200);
      const published = (await (await fetch(`${base}/api/projects`)).json()).categories;
      const residential = published.find((entry) => entry.slug === "residential");
      assert.deepEqual(residential.images, project.images);
      assert.ok(!residential.images.includes(removed));
      assert.deepEqual(published.find((entry) => entry.slug === "commercial"), originalProjects[1].project);
      assert.ok(published.find((entry) => entry.slug === "hospitality").images.includes(removed), "Shared images in other categories remain intact");
      const html = await (await fetch(`${base}/projects/residential`)).text();
      assert.ok(html.includes(newProjectImage));
      assert.match(html, /<title>Residential Projects \| Window King<\/title>/);
    });

    await t.test("project saves reject stale drafts, invalid images and URL renames", async () => {
      const stale = structuredClone(customProject);
      const project = { ...customProject.project, description: "Updated hospitality description" };
      const saved = await saveProject({ project, revision: customProject.revision });
      assert.equal(saved.status, 200);
      customProject = await saved.json();
      assert.equal((await saveProject(stale)).status, 409);
      assert.equal((await saveProject({ project: { ...project, slug: "changed-url" }, revision: customProject.revision }, "hospitality")).status, 400);
      assert.equal((await saveProject({ project: { ...project, images: ["javascript:alert(1)"] }, revision: customProject.revision })).status, 400);
      const empty = { ...customProject.project, image: "", images: [] };
      const cleared = await saveProject({ project: empty, revision: customProject.revision });
      assert.equal(cleared.status, 200);
      const publicProject = (await (await fetch(`${base}/api/projects`)).json()).categories.find((entry) => entry.slug === "hospitality");
      assert.deepEqual(publicProject.images, [], "Deleting every image does not restore the original gallery");
      const page = await fetch(`${base}/projects/hospitality`);
      assert.equal(page.status, 200);
      assert.match(await page.text(), /No project images have been added yet/);
      assert.equal((await fetch(`${base}/projects/nonexistent-category`)).status, 404);
    });

    await t.test("category names matching image features remain editable", async () => {
      const created = await createProject({ slug: "images", title: "Images", navTitle: "Images", description: "Additional project images", image: "", images: [], stats: [] });
      assert.equal(created.status, 201);
      const settings = await created.json();
      settings.project.description = "Updated additional project images";
      assert.equal((await saveProject(settings)).status, 200);
      assert.equal((await fetch(`${base}/projects/images`)).status, 200);
    });

    const removeProject = (slug, revision, authorized = true) => fetch(`${base}/api/admin/projects/categories/${slug}`, {
      method: "DELETE", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json" }, body: JSON.stringify({ revision }),
    });

    await t.test("category deletion requires authentication and rejects stale versions", async () => {
      const settings = (await (await fetch(`${base}/api/admin/projects`, { headers: adminHeaders() })).json()).categories.find((row) => row.project.slug === "images");
      assert.equal((await removeProject("images", settings.revision, false)).status, 401);
      assert.equal((await removeProject("images", settings.revision - 1)).status, 409);
      assert.equal((await removeProject("images", -1)).status, 400);
      assert.equal((await fetch(`${base}/projects/images`)).status, 200);
      const before = await db.collection("project_images").countDocuments();
      assert.equal((await removeProject("images", settings.revision)).status, 200);
      assert.equal((await fetch(`${base}/projects/images`)).status, 404);
      const publicRows = (await (await fetch(`${base}/api/projects`)).json()).categories;
      assert.ok(!publicRows.some((row) => row.slug === "images"));
      assert.ok(!(await (await fetch(`${base}/projects`)).text()).includes('href="/projects/images"'));
      assert.equal(await db.collection("project_images").countDocuments(), before, "Category deletion does not delete shared image files");
      assert.equal((await fetch(`${base}${newProjectImage}`)).status, 200);
      assert.equal((await saveProject(settings)).status, 409, "An old draft cannot revive a deleted category");
    });

    await t.test("deleting a built-in category persists and prevents default content reappearing", async () => {
      const gallery = originalProjects.find((row) => row.project.slug === "gallery");
      assert.equal((await removeProject("gallery", gallery.revision)).status, 200);
      for (let i = 0; i < 2; i++) {
        const rows = (await (await fetch(`${base}/api/admin/projects`, { headers: adminHeaders() })).json()).categories;
        assert.ok(!rows.some((row) => row.project.slug === "gallery"));
        assert.ok(!(await (await fetch(`${base}/api/projects`)).json()).categories.some((row) => row.slug === "gallery"));
      }
      assert.equal((await fetch(`${base}/projects/gallery`)).status, 404);
      assert.equal((await saveProject(gallery)).status, 409);
      const stored = await db.collection("project_categories").findOne({ _id: "gallery" });
      assert.equal(stored.deleted, true);
      assert.equal(stored.updatedBy, "testadmin");
      assert.equal((await fetch(`${base}/projects/commercial`)).status, 200, "Other category pages remain available");
    });

    await t.test("deleting every category leaves an empty list and allows explicit recreation", async () => {
      const rows = (await (await fetch(`${base}/api/admin/projects`, { headers: adminHeaders() })).json()).categories;
      for (const row of rows) assert.equal((await removeProject(row.project.slug, row.revision)).status, 200);
      assert.deepEqual((await (await fetch(`${base}/api/admin/projects`, { headers: adminHeaders() })).json()).categories, []);
      assert.deepEqual((await (await fetch(`${base}/api/projects`)).json()).categories, []);
      assert.match(await (await fetch(`${base}/projects`)).text(), /Projects will be added soon/);
      const project = { ...originalProjects[0].project, title: "Recreated residential category", image: "", images: [] };
      const response = await createProject(project);
      assert.equal(response.status, 201);
      const restored = await response.json();
      assert.ok(restored.revision > 1, "Versions continue across deletion and recreation");
      assert.equal((await fetch(`${base}/projects/residential`)).status, 200);
      assert.equal((await saveProject(originalProjects[0])).status, 409);
      assert.equal((await removeProject("residential", originalProjects[0].revision)).status, 409);
    });

    const createCatalog = (category) => fetch(`${base}/api/admin/products`, { method: "POST", headers: { ...adminHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(category) });
    const saveCatalog = (settings, slug = settings.category.slug) => fetch(`${base}/api/admin/products/categories/${slug}`, { method: "PUT", headers: { ...adminHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(settings) });
    const deleteCatalog = (slug, revision, authorized = true) => fetch(`${base}/api/admin/products/categories/${slug}`, { method: "DELETE", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json" }, body: JSON.stringify({ revision }) });
    const uploadCatalog = (body, authorized = true) => fetch(`${base}/api/admin/products/images`, { method: "POST", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "image/png" }, body });
    let originalCatalog;
    let steel;
    let timber;
    let productAsset;

    await t.test("product administration requires login and preserves the original catalogue URLs and metadata", async () => {
      assert.equal((await fetch(`${base}/admin/products`)).status, 200);
      assert.equal((await fetch(`${base}/api/admin/products`)).status, 401);
      assert.equal((await fetch(`${base}/api/admin/products`, { method: "POST", body: "{}" })).status, 401);
      assert.equal((await deleteCatalog("upvc", 0, false)).status, 401);
      originalCatalog = (await (await fetch(`${base}/api/admin/products`, { headers: adminHeaders() })).json()).categories;
      assert.deepEqual(originalCatalog.map((row) => row.category.slug), ["upvc", "aluminium"]);
      assert.equal(await db.collection("product_categories").countDocuments(), 0);
      const item = originalCatalog[0].category.products[0];
      assert.equal(item.slug, "upvc-sliding-window");
      const page = await fetch(`${base}/products/upvc/${item.slug}`);
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.match(html, /<title>uPVC Sliding Window \| Window King<\/title>/);
      assert.ok(html.includes(item.description));
      const category = await (await fetch(`${base}/products/upvc`)).text();
      assert.match(category, /<title>uPVC Window and Door Series \| Window King<\/title>/);
    });

    await t.test("product categories can be created and become available without rebuilding", async () => {
      const category = { slug: "steel", title: "Steel Window and Door Series", navTitle: "Steel Series", material: "Steel", description: "Steel products for modern spaces.", image: "", products: [] };
      const response = await createCatalog(category);
      assert.equal(response.status, 201);
      steel = await response.json();
      assert.equal((await createCatalog(category)).status, 409);
      assert.equal((await createCatalog({ ...category, slug: "upvc" })).status, 409);
      assert.equal((await createCatalog({ ...category, slug: "../bad" })).status, 400);
      assert.equal((await fetch(`${base}/products/steel`)).status, 200);
      assert.match(await (await fetch(`${base}/products`)).text(), /href="\/products\/steel"/);
      assert.equal((await (await fetch(`${base}/api/products`)).json()).categories.length, 3);
    });

    await t.test("products can be created within a chosen category with their own detail pages", async () => {
      const product = { slug: "steel-entry-door", title: "Steel Entry Door", description: "A secure steel door.", kind: "door", image: "", images: [], diagramImages: [], features: ["Custom sizes", "Reliable fitting"] };
      const response = await saveCatalog({ category: { ...steel.category, products: [product] }, revision: steel.revision });
      assert.equal(response.status, 200);
      steel = await response.json();
      const page = await fetch(`${base}/products/steel/steel-entry-door`);
      assert.equal(page.status, 200);
      assert.match(await page.text(), /<title>Steel Entry Door \| Window King<\/title>/);
      assert.match(await (await fetch(`${base}/products/steel`)).text(), /href="\/products\/steel\/steel-entry-door"/);
      assert.equal((await saveCatalog({ category: { ...steel.category, products: [product, product] }, revision: steel.revision })).status, 400);
    });

    await t.test("product images are validated, uploaded to MongoDB and published through category saves", async () => {
      assert.equal((await uploadCatalog("file", false)).status, 401);
      assert.equal((await uploadCatalog("<svg></svg>" )).status, 400);
      assert.equal((await uploadCatalog(Buffer.alloc(5 * 1024 * 1024 + 1))).status, 413);
      const png = await sharp({ create: { width: 24, height: 16, channels: 4, background: { r: 20, g: 60, b: 90, alpha: 0.5 } } }).png().toBuffer();
      const response = await uploadCatalog(png);
      assert.equal(response.status, 201);
      productAsset = (await response.json()).imageUrl;
      assert.match(productAsset, /^\/api\/products\/images\/[a-f0-9]{24}$/);
      const image = await fetch(`${base}${productAsset}`);
      assert.equal(image.headers.get("content-type"), "image/webp");
      assert.equal((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).width, 24);
      assert.equal(await db.collection("product_images").countDocuments(), 1);
      assert.equal((await (await fetch(`${base}/api/products`)).json()).categories.find((entry) => entry.slug === "steel").products[0].image, "", "Uploads do not publish before saving");
      const category = structuredClone(steel.category);
      category.image = productAsset;
      category.products[0] = { ...category.products[0], title: "Updated Steel Entry Door", description: "Updated product description.", image: productAsset, images: [productAsset], diagramImages: [productAsset] };
      const saved = await saveCatalog({ category, revision: steel.revision });
      assert.equal(saved.status, 200);
      steel = await saved.json();
      const html = await (await fetch(`${base}/products/steel/steel-entry-door`)).text();
      assert.match(html, /<title>Updated Steel Entry Door \| Window King<\/title>/);
      assert.ok(html.includes(productAsset));
      assert.equal((await fetch(`${base}/products/steel/updated-steel-entry-door`)).status, 404, "Editing a name keeps the original product URL");
      assert.equal((await saveCatalog({ category: { ...category, image: "javascript:alert(1)" }, revision: steel.revision })).status, 400);
    });

    await t.test("product and category updates reject stale saves and keep category URLs fixed", async () => {
      const stale = structuredClone(steel);
      const category = { ...steel.category, title: "Steel Products", navTitle: "Steel Products", description: "Updated steel category." };
      const response = await saveCatalog({ category, revision: steel.revision });
      assert.equal(response.status, 200);
      steel = await response.json();
      assert.equal((await saveCatalog(stale)).status, 409);
      assert.equal((await saveCatalog({ category: { ...category, slug: "renamed" }, revision: steel.revision }, "steel")).status, 400);
      assert.equal((await deleteCatalog("steel", stale.revision)).status, 409);
      assert.match(await (await fetch(`${base}/products/steel`)).text(), /<title>Steel Products \| Window King<\/title>/);
      const created = await createCatalog({ ...category, slug: "timber", title: "Timber Products", material: "Timber" });
      assert.equal(created.status, 201, "Product slugs can be reused in different categories");
      timber = await created.json();
    });

    await t.test("product deletion affects only its own category and persists for built-in products", async () => {
      const stale = structuredClone(steel);
      const response = await saveCatalog({ category: { ...steel.category, products: [] }, revision: steel.revision });
      assert.equal(response.status, 200);
      steel = await response.json();
      assert.equal((await fetch(`${base}/products/steel/steel-entry-door`)).status, 404);
      assert.equal((await fetch(`${base}/products/timber/steel-entry-door`)).status, 200);
      assert.equal((await fetch(`${base}${productAsset}`)).status, 200, "Shared image assets are retained");
      assert.match(await (await fetch(`${base}/products/steel`)).text(), /No products in this category yet/);
      assert.equal((await saveCatalog(stale)).status, 409);
      const upvc = structuredClone(originalCatalog[0]);
      const removed = upvc.category.products.shift();
      const saved = await saveCatalog(upvc);
      assert.equal(saved.status, 200);
      const publicRows = (await (await fetch(`${base}/api/products`)).json()).categories;
      assert.ok(!publicRows.find((row) => row.slug === "upvc").products.some((item) => item.slug === removed.slug));
      assert.equal((await fetch(`${base}/products/upvc/${removed.slug}`)).status, 404);
      assert.deepEqual(publicRows.find((row) => row.slug === "aluminium"), originalCatalog[1].category);
    });

    await t.test("category deletion removes all nested product pages without restoring defaults", async () => {
      assert.equal((await deleteCatalog("timber", timber.revision)).status, 200);
      assert.equal((await fetch(`${base}/products/timber`)).status, 404);
      assert.equal((await fetch(`${base}/products/timber/steel-entry-door`)).status, 404);
      const rows = (await (await fetch(`${base}/api/admin/products`, { headers: adminHeaders() })).json()).categories;
      const upvc = rows.find((row) => row.category.slug === "upvc");
      assert.equal((await deleteCatalog("upvc", upvc.revision)).status, 200);
      assert.equal((await fetch(`${base}/products/upvc`)).status, 404);
      assert.ok(!(await (await fetch(`${base}/api/products`)).json()).categories.some((row) => row.slug === "upvc"));
      assert.equal((await saveCatalog(originalCatalog[0])).status, 409);
      assert.equal((await fetch(`${base}/products/aluminium`)).status, 200);
      const current = (await (await fetch(`${base}/api/admin/products`, { headers: adminHeaders() })).json()).categories;
      for (const row of current) assert.equal((await deleteCatalog(row.category.slug, row.revision)).status, 200);
      assert.deepEqual((await (await fetch(`${base}/api/products`)).json()).categories, []);
      assert.match(await (await fetch(`${base}/products`)).text(), /Products will be added soon/);
      const restored = await createCatalog({ ...originalCatalog[0].category, products: [] });
      assert.equal(restored.status, 201);
      assert.ok((await restored.json()).revision > upvc.revision);
      assert.equal((await saveCatalog(originalCatalog[0])).status, 409);
      assert.equal((await fetch(`${base}/products/upvc`)).status, 200);
    });

    let hero;
    let heroImage;
    const readHero = () => fetch(`${base}/api/admin/home/hero`, { headers: adminHeaders() });
    const saveHero = (body, authorized = true) => fetch(`${base}/api/admin/home/hero`, { method: "PUT", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const uploadHero = (body, authorized = true) => fetch(`${base}/api/admin/home/hero/images`, { method: "POST", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "image/png" }, body });

    await t.test("home hero administration requires login and preserves the original banner defaults", async () => {
      assert.equal((await fetch(`${base}/admin/home`)).status, 200);
      assert.equal((await fetch(`${base}/api/admin/home/hero`)).status, 401);
      assert.equal((await saveHero({}, false)).status, 401);
      assert.equal((await uploadHero("image", false)).status, 401);
      hero = await (await readHero()).json();
      assert.equal(hero.revision, 0);
      assert.deepEqual(hero.slides.map((slide) => slide.image), [1, 2, 3, 4].map((index) => `/images/banner/banner${index}.png`));
      const response = await fetch(`${base}/api/home/hero`);
      assert.match(response.headers.get("cache-control"), /no-store/);
      assert.deepEqual(await response.json(), { slides: hero.slides });
      assert.equal(await db.collection("home_hero").countDocuments(), 0, "Reading defaults does not write to the database");
    });

    await t.test("hero images are validated and uploads do not publish slides", async () => {
      assert.equal((await uploadHero("<svg></svg>")).status, 400);
      assert.equal((await uploadHero(Buffer.alloc(5 * 1024 * 1024 + 1))).status, 413);
      const png = await sharp({ create: { width: 32, height: 18, channels: 3, background: "#143c35" } }).png().toBuffer();
      const uploaded = await uploadHero(png);
      assert.equal(uploaded.status, 201);
      heroImage = (await uploaded.json()).imageUrl;
      assert.match(heroImage, /^\/api\/home\/hero\/images\/[a-f0-9]{24}$/);
      const asset = await fetch(`${base}${heroImage}`);
      assert.equal(asset.headers.get("content-type"), "image/webp");
      assert.equal((await sharp(Buffer.from(await asset.arrayBuffer())).metadata()).width, 32);
      assert.equal((await fetch(`${base}/api/home/hero/images/invalid`)).status, 404);
      assert.deepEqual((await (await fetch(`${base}/api/home/hero`)).json()).slides, hero.slides);
    });

    await t.test("hero slides support create, edit, ordering and deletion with stale-save protection", async () => {
      const originalFooter = await (await fetch(`${base}/api/footer`)).json();
      const initial = structuredClone(hero);
      const slide = { id: "new-hero-slide", image: heroImage };
      let response = await saveHero({ ...hero, slides: [...hero.slides, slide] });
      assert.equal(response.status, 200);
      hero = await response.json();
      assert.equal(hero.slides.length, 5);
      assert.deepEqual((await (await fetch(`${base}/api/home/hero`)).json()).slides, hero.slides);
      assert.equal((await saveHero(initial)).status, 409);
      const updated = [{ ...slide, image: initial.slides[1].image }, ...initial.slides.toReversed()];
      response = await saveHero({ ...hero, slides: updated });
      assert.equal(response.status, 200);
      hero = await response.json();
      assert.deepEqual((await (await fetch(`${base}/api/home/hero`)).json()).slides, updated);
      for (const body of [null, { ...hero, revision: -1 }, { ...hero, footer: {} }, { ...hero, slides: [slide, slide] }, { ...hero, slides: [{ ...slide, image: "javascript:alert(1)" }] }, { ...hero, slides: [{ ...slide, image: "/api/projects/images/000000000000000000000000" }] }, { ...hero, slides: Array.from({ length: 21 }, (_, i) => ({ ...slide, id: `slide-${i}` })) }]) {
        assert.equal((await saveHero(body)).status, 400);
      }
      response = await saveHero({ ...hero, slides: [] });
      assert.equal(response.status, 200);
      hero = await response.json();
      assert.deepEqual((await (await readHero()).json()).slides, []);
      assert.deepEqual(await (await fetch(`${base}/api/home/hero`)).json(), { slides: [] }, "Deleted defaults must not return");
      assert.equal((await fetch(`${base}${heroImage}`)).status, 200, "Assets remain available to other drafts and caches");
      assert.deepEqual(await (await fetch(`${base}/api/footer`)).json(), originalFooter, "Hero edits leave other website content intact");
      const restored = await saveHero({ ...hero, slides: initial.slides });
      assert.equal(restored.status, 200, "Slides can be added again after deleting every slide");
    });

    let testimonialSettings;
    let testimonialPhoto;
    const readTestimonials = () => fetch(`${base}/api/admin/testimonials`, { headers: adminHeaders() });
    const saveTestimonials = (body, authorized = true) => fetch(`${base}/api/admin/testimonials`, { method: "PUT", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const uploadTestimonial = (body, authorized = true) => fetch(`${base}/api/admin/testimonials/images`, { method: "POST", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "image/png" }, body });

    await t.test("testimonial administration requires login and preserves both original categories", async () => {
      assert.equal((await fetch(`${base}/admin/testimonials`)).status, 200);
      assert.equal((await fetch(`${base}/api/admin/testimonials`)).status, 401);
      assert.equal((await saveTestimonials({}, false)).status, 401);
      assert.equal((await uploadTestimonial("file", false)).status, 401);
      testimonialSettings = await (await readTestimonials()).json();
      assert.equal(testimonialSettings.revision, 0);
      assert.equal(testimonialSettings.reviews.filter((review) => review.category === "client").length, 3);
      assert.equal(testimonialSettings.reviews.filter((review) => review.category === "google").length, 3);
      const response = await fetch(`${base}/api/testimonials`);
      assert.match(response.headers.get("cache-control"), /no-store/);
      assert.deepEqual(await response.json(), { reviews: testimonialSettings.reviews });
      assert.equal(await db.collection("site_testimonials").countDocuments(), 0);
    });

    await t.test("testimonial photos are validated and uploading does not publish reviews", async () => {
      assert.equal((await uploadTestimonial("<svg></svg>")).status, 400);
      assert.equal((await uploadTestimonial(Buffer.alloc(5 * 1024 * 1024 + 1))).status, 413);
      const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#362A71" } }).png().toBuffer();
      const uploaded = await uploadTestimonial(png);
      assert.equal(uploaded.status, 201);
      testimonialPhoto = (await uploaded.json()).imageUrl;
      assert.match(testimonialPhoto, /^\/api\/testimonials\/images\/[a-f0-9]{24}$/);
      const asset = await fetch(`${base}${testimonialPhoto}`);
      assert.equal(asset.headers.get("content-type"), "image/webp");
      assert.equal((await sharp(Buffer.from(await asset.arrayBuffer())).metadata()).width, 20);
      assert.equal((await fetch(`${base}/api/testimonials/images/invalid`)).status, 404);
      assert.deepEqual(await (await fetch(`${base}/api/testimonials`)).json(), { reviews: testimonialSettings.reviews });
    });

    await t.test("testimonials support create, edit, category moves and stale-save protection", async () => {
      const initial = structuredClone(testimonialSettings);
      const newReview = { id: "new-review", name: "New Customer", role: "Home Owner", content: "Our windows were installed neatly.", rating: 4, category: "client", src: testimonialPhoto };
      let response = await saveTestimonials({ ...testimonialSettings, reviews: [...testimonialSettings.reviews, newReview] });
      assert.equal(response.status, 200);
      testimonialSettings = await response.json();
      assert.equal(testimonialSettings.reviews.length, 7);
      assert.equal((await saveTestimonials(initial)).status, 409);
      const edited = { ...newReview, name: "Updated Customer", content: "Updated review text.", rating: 5, category: "google", src: "" };
      response = await saveTestimonials({ ...testimonialSettings, reviews: testimonialSettings.reviews.map((review) => review.id === edited.id ? edited : review) });
      assert.equal(response.status, 200);
      testimonialSettings = await response.json();
      const published = (await (await fetch(`${base}/api/testimonials`)).json()).reviews;
      assert.deepEqual(published.find((review) => review.id === edited.id), edited);
      assert.equal(published.filter((review) => review.category === "client").length, 3);
      assert.equal(published.filter((review) => review.category === "google").length, 4);
      for (const body of [null, {}, { ...testimonialSettings, revision: -1 }, { ...testimonialSettings, unsupported: true }, { ...testimonialSettings, reviews: [edited, edited] }, ...[{ category: "unknown" }, { rating: 0 }, { rating: 6 }, { rating: 2.5 }, { name: " " }, { content: "x".repeat(4001) }, { src: "javascript:alert(1)" }, { src: "/api/home/hero/images/000000000000000000000000" }, { verified: true }].map((fields) => ({ ...testimonialSettings, reviews: [{ ...edited, ...fields }] }))]) {
        assert.equal((await saveTestimonials(body)).status, 400);
      }
      assert.deepEqual((await (await fetch(`${base}/api/testimonials`)).json()).reviews, testimonialSettings.reviews);
    });

    await t.test("deleting testimonials persists empty categories and does not affect other homepage data", async () => {
      const heroBefore = await (await fetch(`${base}/api/home/hero`)).json();
      let response = await saveTestimonials({ ...testimonialSettings, reviews: testimonialSettings.reviews.filter((review) => review.category === "google") });
      assert.equal(response.status, 200);
      testimonialSettings = await response.json();
      assert.equal((await (await fetch(`${base}/api/testimonials`)).json()).reviews.some((review) => review.category === "client"), false);
      response = await saveTestimonials({ ...testimonialSettings, reviews: [] });
      assert.equal(response.status, 200);
      testimonialSettings = await response.json();
      assert.deepEqual(await (await fetch(`${base}/api/testimonials`)).json(), { reviews: [] });
      assert.deepEqual((await (await readTestimonials()).json()).reviews, []);
      assert.equal((await fetch(`${base}${testimonialPhoto}`)).status, 200);
      assert.deepEqual(await (await fetch(`${base}/api/home/hero`)).json(), heroBefore);
    });

    let clientSettings;
    let clientLogo;
    let replacementLogo;
    const readClients = () => fetch(`${base}/api/admin/clients`, { headers: adminHeaders() });
    const saveClients = (body, authorized = true) => fetch(`${base}/api/admin/clients`, { method: "PUT", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const uploadClientLogo = (body, authorized = true) => fetch(`${base}/api/admin/clients/logos`, { method: "POST", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "image/png" }, body });

    await t.test("client administration requires login and public defaults contain logos without names", async () => {
      assert.equal((await fetch(`${base}/admin/clients`)).status, 200);
      assert.equal((await fetch(`${base}/api/admin/clients`)).status, 401);
      assert.equal((await saveClients({}, false)).status, 401);
      assert.equal((await uploadClientLogo("file", false)).status, 401);
      clientSettings = await (await readClients()).json();
      assert.equal(clientSettings.revision, 0);
      assert.equal(clientSettings.clients.length, 5);
      assert.equal(clientSettings.clients[0].name, "Window King");
      assert.ok(clientSettings.clients.every((client) => client.logo === "/windowking.png"));
      const response = await fetch(`${base}/api/clients`);
      assert.match(response.headers.get("cache-control"), /no-store/);
      assert.deepEqual(await response.json(), { clients: clientSettings.clients.map(({ id, logo }) => ({ id, logo })) });
      assert.equal(await db.collection("site_clients").countDocuments(), 0);
      const home = await (await fetch(base)).text();
      assert.match(home, /alt="Client logo"/);
      assert.doesNotMatch(home, /alt="Window King Private Limited"/);
    });

    await t.test("client logos are validated, preserve transparency, and do not publish before saving", async () => {
      assert.equal((await uploadClientLogo("<svg></svg>")).status, 400);
      assert.equal((await uploadClientLogo(Buffer.alloc(5 * 1024 * 1024 + 1))).status, 413);
      const png = await sharp({ create: { width: 40, height: 24, channels: 4, background: { r: 54, g: 42, b: 113, alpha: 0.5 } } }).png().toBuffer();
      const uploaded = await uploadClientLogo(png);
      assert.equal(uploaded.status, 201);
      clientLogo = (await uploaded.json()).imageUrl;
      assert.match(clientLogo, /^\/api\/clients\/logos\/[a-f0-9]{24}$/);
      const asset = await fetch(`${base}${clientLogo}`);
      assert.equal(asset.headers.get("content-type"), "image/webp");
      const metadata = await sharp(Buffer.from(await asset.arrayBuffer())).metadata();
      assert.equal(metadata.width, 40);
      assert.equal(metadata.hasAlpha, true);
      replacementLogo = (await (await uploadClientLogo(png)).json()).imageUrl;
      assert.notEqual(clientLogo, replacementLogo);
      assert.equal((await fetch(`${base}/api/clients/logos/invalid`)).status, 404);
      assert.deepEqual((await (await fetch(`${base}/api/clients`)).json()).clients, clientSettings.clients.map(({ id, logo }) => ({ id, logo })));
    });

    await t.test("clients support creation, private name edits, logo replacement and stale-save protection", async () => {
      const initial = structuredClone(clientSettings);
      const client = { id: "new-client", name: "Private Client Reference 834", logo: clientLogo };
      let response = await saveClients({ ...clientSettings, clients: [...clientSettings.clients, client] });
      assert.equal(response.status, 200);
      clientSettings = await response.json();
      assert.equal(clientSettings.clients.length, 6);
      assert.equal((await saveClients(initial)).status, 409);
      const edited = { ...client, name: "Updated Private Reference 834", logo: replacementLogo };
      response = await saveClients({ ...clientSettings, clients: clientSettings.clients.map((entry) => entry.id === client.id ? edited : entry) });
      assert.equal(response.status, 200);
      clientSettings = await response.json();
      assert.deepEqual(clientSettings.clients.find((entry) => entry.id === client.id), edited);
      const published = await (await fetch(`${base}/api/clients`)).json();
      assert.deepEqual(published.clients.find((entry) => entry.id === client.id), { id: client.id, logo: replacementLogo });
      assert.doesNotMatch(JSON.stringify(published), /Private|name|revision|updatedBy/);
      for (const body of [null, {}, { ...clientSettings, revision: -1 }, { ...clientSettings, unsupported: true }, { ...clientSettings, clients: [edited, edited] }, { ...clientSettings, clients: Array.from({ length: 201 }, (_, i) => ({ ...edited, id: `client-${i}` })) }, ...[{ name: " " }, { name: "x".repeat(121) }, { logo: "" }, { logo: "javascript:alert(1)" }, { logo: "/api/home/hero/images/000000000000000000000000" }, { caption: "Should not be public" }].map((fields) => ({ ...clientSettings, clients: [{ ...edited, ...fields }] }))]) {
        assert.equal((await saveClients(body)).status, 400);
      }
      assert.equal((await saveClients({ ...clientSettings, clients: [{ ...edited, logo: "/api/clients/logos/000000000000000000000000" }] })).status, 503);
      assert.deepEqual(await (await fetch(`${base}/api/clients`)).json(), published, "Invalid updates leave published logos intact");
    });

    await t.test("deleting clients persists empty lists and leaves other homepage sections unchanged", async () => {
      const heroBefore = await (await fetch(`${base}/api/home/hero`)).json();
      const testimonialsBefore = await (await fetch(`${base}/api/testimonials`)).json();
      let response = await saveClients({ ...clientSettings, clients: clientSettings.clients.filter((client) => client.id !== "new-client") });
      assert.equal(response.status, 200);
      clientSettings = await response.json();
      assert.equal(clientSettings.clients.length, 5);
      response = await saveClients({ ...clientSettings, clients: [] });
      assert.equal(response.status, 200);
      clientSettings = await response.json();
      assert.deepEqual(await (await fetch(`${base}/api/clients`)).json(), { clients: [] });
      assert.deepEqual((await (await readClients()).json()).clients, []);
      assert.equal((await fetch(`${base}${clientLogo}`)).status, 200);
      assert.equal((await fetch(`${base}${replacementLogo}`)).status, 200);
      const recreated = await saveClients({ ...clientSettings, clients: [{ id: "restored-client", name: "Admin only", logo: replacementLogo }] });
      assert.equal(recreated.status, 200);
      clientSettings = await recreated.json();
      assert.deepEqual(await (await fetch(`${base}/api/home/hero`)).json(), heroBefore);
      assert.deepEqual(await (await fetch(`${base}/api/testimonials`)).json(), testimonialsBefore);
    });

    let originalBlogs;
    let draftBlog;
    let blogImage;
    const readBlogs = () => fetch(`${base}/api/admin/blogs`, { headers: adminHeaders() });
    const createBlog = (post, authorized = true) => fetch(`${base}/api/admin/blogs`, { method: "POST", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json" }, body: JSON.stringify(post) });
    const saveBlog = (settings, path = settings.post.slug, authorized = true) => fetch(`${base}/api/admin/blogs/posts/${path}`, { method: "PUT", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json" }, body: JSON.stringify(settings) });
    const deleteBlog = (slug, revision, authorized = true) => fetch(`${base}/api/admin/blogs/posts/${slug}`, { method: "DELETE", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json" }, body: JSON.stringify({ revision }) });
    const uploadBlog = (body, authorized = true) => fetch(`${base}/api/admin/blogs/images`, { method: "POST", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "image/png" }, body });
    const previewBlog = (description, authorized = true) => fetch(`${base}/api/admin/blogs/preview`, { method: "POST", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json" }, body: JSON.stringify({ description }) });

    await t.test("blog administration requires login and preserves existing articles, URLs and metadata", async () => {
      assert.equal((await fetch(`${base}/admin/blogs`)).status, 200);
      assert.equal((await fetch(`${base}/api/admin/blogs`)).status, 401);
      assert.equal((await createBlog({}, false)).status, 401);
      assert.equal((await deleteBlog("unknown", 0, false)).status, 401);
      assert.equal((await uploadBlog("file", false)).status, 401);
      assert.equal((await previewBlog("<p>Text</p>", false)).status, 401);
      originalBlogs = (await (await readBlogs()).json()).posts;
      assert.equal(originalBlogs.length, 4);
      assert.ok(originalBlogs.every((entry) => entry.revision === 0 && entry.post.status === "published"));
      assert.equal(await db.collection("blog_posts").countDocuments(), 0);
      const first = originalBlogs[0].post;
      const page = await fetch(`${base}/blog/${first.slug}`);
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.ok(html.includes(`${first.title} | Window King Blog`));
      assert.ok(html.includes(first.excerpt));
      assert.ok(html.includes("23 Dec 2025"));
      assert.ok(html.includes("Start With Room Usage"));
      const summary = await (await fetch(`${base}/api/blogs`)).json();
      assert.equal(summary.posts.length, 4);
      assert.equal(summary.posts[0].readTime, "4 min read");
      assert.doesNotMatch(JSON.stringify(summary), /description|revision|updatedBy|status/);
    });

    await t.test("blog uploads and sanitized draft previews do not publish or create articles", async () => {
      assert.equal((await uploadBlog("<svg></svg>")).status, 400);
      assert.equal((await uploadBlog(Buffer.alloc(5 * 1024 * 1024 + 1))).status, 413);
      const png = await sharp({ create: { width: 32, height: 18, channels: 3, background: "#362A71" } }).png().toBuffer();
      const response = await uploadBlog(png);
      assert.equal(response.status, 201);
      blogImage = (await response.json()).imageUrl;
      assert.match(blogImage, /^\/api\/blogs\/images\/[a-f0-9]{24}$/);
      assert.equal((await fetch(`${base}${blogImage}`)).headers.get("content-type"), "image/webp");
      assert.equal((await fetch(`${base}/api/blogs/images/invalid`)).status, 404);
      const preview = await previewBlog('<h2>Preview</h2><p onclick="alert(1)" style="text-align: center; position: fixed">Safe <strong>text</strong></p><script>unsafeMarker834()</script><a href="javascript:alert(1)">bad link</a><iframe src="https://example.com"></iframe>');
      assert.equal(preview.status, 200);
      const html = (await preview.json()).description;
      assert.match(html, /<strong>text<\/strong>/);
      assert.match(html, /text-align:center/);
      assert.doesNotMatch(html, /onclick|script|unsafeMarker834|javascript|iframe|position/);
      assert.equal(await db.collection("blog_posts").countDocuments(), 0);
      assert.equal((await (await fetch(`${base}/api/blogs`)).json()).posts.length, 4);
    });

    await t.test("new blog drafts remain private from public URLs, listings and the homepage", async () => {
      const post = { slug: "new-window-guide", title: "Private New Window Guide 834", publishedOn: "2026-12-08", excerpt: "A new practical guide.", category: "Window Advice", image: blogImage, description: "<p>A draft with <strong>formatted content</strong>.</p>", status: "draft" };
      const response = await createBlog(post);
      assert.equal(response.status, 201);
      draftBlog = await response.json();
      assert.equal((await createBlog(post)).status, 409);
      assert.equal((await createBlog({ ...post, slug: originalBlogs[0].post.slug })).status, 409);
      assert.equal((await fetch(`${base}/blog/${post.slug}`)).status, 404);
      assert.equal((await (await fetch(`${base}/api/blogs`)).json()).posts.some((entry) => entry.slug === post.slug), false);
      assert.doesNotMatch(await (await fetch(base)).text(), /Private New Window Guide 834/);
    });

    await t.test("publishing rich descriptions preserves formatting and rejects unsafe markup", async () => {
      const stale = structuredClone(draftBlog);
      const description = `<h2>Detailed window guide</h2><p style="text-align: center"><strong>Bold</strong> <em>Italic</em> <u>Underline</u> <s>Strike</s> <span style="color: #362a71; font-size: 24px; font-family: Georgia">Styled</span> <mark style="background-color: #fff1a8">Highlight</mark></p><ul><li>First point</li></ul><ol><li>Second point</li></ol><blockquote>Helpful advice</blockquote><pre><code>sample code</code></pre><hr><a href="https://example.com" target="_self">Safe link</a><table><tbody><tr><th>Feature</th><td>Quiet</td></tr></tbody></table><img src="${blogImage}" alt="Window illustration"><p onmouseover="unsafeMarker834()">Safe paragraph</p><script>unsafeMarker834()</script><img src="https://example.com/tracker.png" onerror="unsafeMarker834()"><a href="javascript:unsafeMarker834()">Bad link</a>`;
      const response = await saveBlog({ post: { ...draftBlog.post, title: "Published Window Guide 834", status: "published", description }, revision: draftBlog.revision });
      assert.equal(response.status, 200);
      draftBlog = await response.json();
      for (const tag of ["h2", "strong", "em", "u", "s", "mark", "ul", "ol", "blockquote", "pre", "code", "hr", "table", "th", "td", "img"]) assert.match(draftBlog.post.description, new RegExp(`<${tag}[ >]`));
      assert.match(draftBlog.post.description, /text-align:center/);
      assert.match(draftBlog.post.description, /font-size:24px/);
      assert.match(draftBlog.post.description, /rel="noopener noreferrer"/);
      assert.doesNotMatch(draftBlog.post.description, /unsafeMarker834|onerror|onmouseover|<script|javascript:|tracker.png/);
      assert.match(draftBlog.post.readTime, /^\d+ min read$/);
      assert.equal((await saveBlog(stale)).status, 409);
      const page = await fetch(`${base}/blog/${draftBlog.post.slug}`);
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.match(html, /Published Window Guide 834/);
      assert.match(html, /<strong>Bold<\/strong>/);
      assert.doesNotMatch(html, /unsafeMarker834/);
      assert.match(await (await fetch(base)).text(), /Published Window Guide 834/);
      const summary = (await (await fetch(`${base}/api/blogs`)).json()).posts;
      assert.equal(summary[0].slug, draftBlog.post.slug);
      assert.match(await (await fetch(`${base}/blog`)).text(), /Published Window Guide 834/);
      assert.equal((await saveBlog({ post: { ...draftBlog.post, slug: "changed-slug" }, revision: draftBlog.revision }, draftBlog.post.slug)).status, 400);
      assert.equal((await fetch(`${base}/blog/changed-slug`)).status, 404);
    });

    await t.test("invalid blog fields, dates, images and cross-site writes cannot alter saved articles", async () => {
      const post = draftBlog.post;
      for (const value of [null, {}, ...[{ slug: "../bad" }, { title: " " }, { title: "x".repeat(201) }, { publishedOn: "2026-02-30" }, { category: "" }, { status: "unknown" }, { image: "https://example.com/image.png" }, { description: "<p></p>" }, { description: "<script>bad()</script>" }, { description: "x".repeat(100001) }, { unsupported: true }].map((fields) => ({ ...post, ...fields }))]) {
        assert.equal((await createBlog(value)).status, 400);
      }
      assert.equal((await createBlog({ ...post, slug: "missing-image", image: "/api/blogs/images/000000000000000000000000" })).status, 400);
      assert.equal((await createBlog({ ...post, slug: "missing-inline", description: '<p>Text</p><img src="/api/blogs/images/000000000000000000000000">' })).status, 400);
      const crossSite = await fetch(`${base}/api/admin/blogs`, { method: "POST", headers: { ...adminHeaders(), "sec-fetch-site": "cross-site", "Content-Type": "application/json" }, body: JSON.stringify({ ...post, slug: "cross-site" }) });
      assert.equal(crossSite.status, 403);
      assert.equal((await saveBlog({ post, revision: -1 })).status, 400);
      assert.deepEqual((await (await readBlogs()).json()).posts.find((row) => row.post.slug === post.slug), draftBlog);
    });

    await t.test("unpublishing and deleting blogs persist, including defaults and empty public lists", async () => {
      const response = await saveBlog({ post: { ...draftBlog.post, status: "draft" }, revision: draftBlog.revision });
      assert.equal(response.status, 200);
      draftBlog = await response.json();
      assert.equal((await fetch(`${base}/blog/${draftBlog.post.slug}`)).status, 404);
      assert.doesNotMatch(await (await fetch(base)).text(), /Published Window Guide 834/);
      const beforeDelete = structuredClone(originalBlogs[0]);
      assert.equal((await deleteBlog(beforeDelete.post.slug, beforeDelete.revision)).status, 200);
      assert.equal((await fetch(`${base}/blog/${beforeDelete.post.slug}`)).status, 404);
      assert.equal((await saveBlog(beforeDelete)).status, 409);
      const rows = (await (await readBlogs()).json()).posts;
      for (const row of rows) assert.equal((await deleteBlog(row.post.slug, row.revision)).status, 200);
      assert.deepEqual(await (await fetch(`${base}/api/blogs`)).json(), { posts: [] });
      assert.match(await (await fetch(`${base}/blog`)).text(), /No blog posts yet/);
      const home = await (await fetch(base)).text();
      assert.match(home, /No blog posts yet/);
      assert.doesNotMatch(home, /href="\/blog\/perfect-window-design-for-every-room"/);
      assert.deepEqual((await (await readBlogs()).json()).posts, []);
      const recreated = await createBlog({ ...beforeDelete.post, status: "draft" });
      assert.equal(recreated.status, 201);
      assert.ok((await recreated.json()).revision > beforeDelete.revision);
      assert.equal((await saveBlog(beforeDelete)).status, 409);
      assert.equal((await fetch(`${base}${blogImage}`)).status, 200);
    });

    let seoState;
    let contactSeoId;
    let customSeoId;
    const readSeo = () => fetch(`${base}/api/admin/seo`, { headers: adminHeaders() });
    const writeSeo = (method, body, authorized = true) => fetch(`${base}/api/admin/seo`, { method, headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const seoFields = (page, changes = {}) => ({ path: page.path, canonical: page.canonical, metaTitle: page.metaTitle, metaDescription: page.metaDescription, metaKeywords: page.metaKeywords, ...changes });
    const saveSeo = async (page, fields, extra = {}) => {
      const response = await writeSeo("PUT", { id: page.id, revision: seoState.revision, fields, title: page.title, content: page.content || "", published: page.published, ...extra });
      assert.equal(response.status, 200, await response.clone().text());
      seoState = await response.json();
      return seoState.pages.find((entry) => entry.id === page.id);
    };

    await t.test("SEO fields render in the real metadata and URL changes redirect old links", async () => {
      seoState = await (await readSeo()).json();
      const page = seoState.pages.find((entry) => entry.sourcePath === "/contact");
      contactSeoId = page.id;
      const stale = structuredClone(seoState);
      await saveSeo(page, seoFields(page, { path: "/reach-us-834", canonical: "https://windowking.in/reach-us-834", metaTitle: "Contact SEO 834", metaDescription: "Custom contact meta description.", metaKeywords: "seo,contact" }));
      const redirect = await fetch(`${base}/contact?campaign=seo`, { redirect: "manual" });
      assert.equal(redirect.status, 308);
      const destination = new URL(redirect.headers.get("location"), base);
      assert.equal(destination.pathname, "/reach-us-834");
      assert.equal(destination.search, "?campaign=seo");
      const response = await fetch(`${base}/reach-us-834`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.has("x-middleware-request-x-seo-signature"), false);
      const html = await response.text();
      assert.match(html, /<title>Contact SEO 834<\/title>/);
      assert.match(html, /<meta name="description" content="Custom contact meta description\."/);
      assert.match(html, /<meta name="keywords" content="seo,contact"/);
      assert.match(html, /<link rel="canonical" href="https:\/\/windowking.in\/reach-us-834"/);
      assert.equal((await writeSeo("PUT", { id: page.id, revision: stale.revision, fields: seoFields(page) })).status, 409);
      const map = await (await fetch(`${base}/api/seo/routes`)).json();
      assert.equal(map.routes["/reach-us-834"], "/contact");
      assert.doesNotMatch(JSON.stringify(map), /Custom contact meta|metaTitle|content|revision/);
      await db.collection("site_seo").updateOne({ _id: "seo" }, { $unset: { routingKey: "" } });
      assert.equal((await fetch(`${base}/reach-us-834`)).status, 200, "Existing configurations acquire an internal routing key without changing SEO content");
      assert.match((await db.collection("site_seo").findOne({ _id: "seo" })).routingKey, /^[a-f0-9]{64}$/);
      assert.equal((await (await readSeo()).json()).revision, seoState.revision);
    });

    await t.test("SEO discovers new content and overrides nested, static and layout metadata", async () => {
      const category = { ...originalCatalog[0].category, slug: "seo-series", title: "SEO Series", products: [originalCatalog[0].category.products[0]] };
      assert.equal((await createCatalog(category)).status, 201);
      assert.equal((await createProject({ ...originalProjects[0].project, slug: "seo-project", title: "SEO Project" })).status, 201);
      assert.equal((await createBlog({ ...draftBlog.post, slug: "seo-module-article", title: "SEO Module Article", status: "published" })).status, 201);
      seoState = await (await readSeo()).json();
      const paths = ["/about/profile", "/terms", "/products/seo-series", `/products/seo-series/${category.products[0].slug}`, "/projects/seo-project", "/blog/seo-module-article"];
      for (const [index, path] of paths.entries()) {
        const page = seoState.pages.find((entry) => entry.sourcePath === path);
        assert.ok(page, `New page ${path} should be discovered automatically`);
        await saveSeo(page, seoFields(page, { metaTitle: `Page SEO 834 ${index}`, metaDescription: `Page description 834 ${index}`, metaKeywords: "windows,local", canonical: `https://windowking.in${path}` }));
        const response = await fetch(`${base}${path}`);
        assert.equal(response.status, 200);
        const html = await response.text();
        assert.ok(html.includes(`<title>Page SEO 834 ${index}</title>`));
        assert.ok(html.includes(`content="Page description 834 ${index}"`));
      }
      assert.match(await (await fetch(`${base}/privacy-policy`)).text(), /<title>Privacy Policy \| Window King<\/title>/);
    });

    await t.test("SEO rejects collisions, protected URLs, invalid canonical URLs and stale writes", async () => {
      const terms = seoState.pages.find((entry) => entry.sourcePath === "/terms");
      for (const path of ["/contact", "/reach-us-834", "/about/profile"]) assert.equal((await writeSeo("PUT", { id: terms.id, revision: seoState.revision, fields: seoFields(terms, { path }) })).status, 409);
      for (const changes of [{ path: "/admin/seo" }, { path: "/api/secret" }, { path: "/seo-content/private" }, { path: "//evil.example" }, { path: "/unsafe/../contact" }, { path: "/bad?query=x" }, { canonical: "javascript:alert(1)" }, { canonical: "https://user:password@example.com" }, { canonical: "https://example.com/path#fragment" }]) assert.equal((await writeSeo("PUT", { id: terms.id, revision: seoState.revision, fields: seoFields(terms, changes) })).status, 400);
      assert.equal((await writeSeo("POST", {}, false)).status, 401);
      assert.equal((await writeSeo("PUT", {}, false)).status, 401);
      assert.equal((await writeSeo("DELETE", {}, false)).status, 401);
      const crossSite = await fetch(`${base}/api/admin/seo`, { method: "PUT", headers: { ...adminHeaders(), "sec-fetch-site": "cross-site", "Content-Type": "application/json" }, body: "{}" });
      assert.equal(crossSite.status, 403);
      assert.equal((await (await readSeo()).json()).revision, seoState.revision);
    });

    await t.test("custom SEO pages support draft, publishing, nested URLs and sanitized page content", async () => {
      const body = { revision: seoState.revision, title: "Custom SEO Page Heading 834", content: "<h2>Local window solutions</h2><p>Rich <strong>page content</strong>.</p>", published: false, fields: { path: "/landing/custom-seo-834", canonical: "https://windowking.in/landing/custom-seo-834", metaTitle: "Custom SEO Meta 834", metaDescription: "Custom SEO page description.", metaKeywords: "puri,windows" } };
      let response = await writeSeo("POST", body);
      assert.equal(response.status, 201);
      seoState = await response.json(); customSeoId = seoState.savedId;
      let page = seoState.pages.find((entry) => entry.id === customSeoId);
      assert.equal((await fetch(`${base}${page.path}`)).status, 404);
      assert.equal((await fetch(`${base}${page.sourcePath}`)).status, 404);
      assert.equal((await (await fetch(`${base}/api/seo/routes`)).json()).routes[page.path], undefined);
      assert.doesNotMatch(await (await fetch(`${base}/sitemap.xml`)).text(), /landing\/custom-seo-834/);
      page = await saveSeo(page, seoFields(page), { published: true, content: `${page.content}<script>unsafeSeoMarker834()</script><p onclick="unsafeSeoMarker834()">Safe content</p>` });
      response = await fetch(`${base}${page.path}`);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.match(html, /<title>Custom SEO Meta 834<\/title>/);
      assert.match(html, /Custom SEO Page Heading 834/);
      assert.match(html, /<strong>page content<\/strong>/);
      assert.doesNotMatch(html, /unsafeSeoMarker834/);
      assert.equal((html.match(/<h1\b/g) || []).length, 1);
      assert.equal((await fetch(`${base}${page.sourcePath}`)).status, 404, "Internal rendering routes remain inaccessible");
      assert.equal((await fetch(`${base}${page.sourcePath}`, { headers: { "x-seo-source": page.sourcePath, "x-seo-public": page.path, "x-seo-signature": "0".repeat(64) } })).status, 404, "Forged rewrite headers cannot bypass internal route protection");
      assert.doesNotMatch(JSON.stringify(seoState), /routingKey/);
      const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
      assert.match(sitemap, /landing\/custom-seo-834/);
      assert.match(sitemap, /reach-us-834/);
      assert.doesNotMatch(sitemap, /\/admin|\/seo-content|<loc>[^<]*\/contact<\/loc>/);
      const robots = await (await fetch(`${base}/robots.txt`)).text();
      assert.match(robots, /Disallow: \/admin/);
      assert.match(robots, /sitemap.xml/);
    });

    await t.test("SEO URLs remain reserved against future blogs, products and project categories", async () => {
      const page = seoState.pages.find((entry) => entry.id === customSeoId);
      const first = await saveSeo(page, seoFields(page, { path: "/blog/reserved-seo-834" }));
      assert.equal((await createBlog({ ...draftBlog.post, slug: "reserved-seo-834", status: "draft" })).status, 409);
      const second = await saveSeo(first, seoFields(first, { path: "/products/reserved-seo-834" }));
      assert.equal((await createCatalog({ ...originalCatalog[0].category, slug: "reserved-seo-834", products: [] })).status, 409);
      const third = await saveSeo(second, seoFields(second, { path: "/projects/reserved-seo-834" }));
      assert.equal((await createProject({ ...originalProjects[0].project, slug: "reserved-seo-834" })).status, 409);
      const final = await saveSeo(third, seoFields(third, { path: "/landing/final-seo-834", canonical: "https://windowking.in/landing/final-seo-834" }));
      const redirect = await fetch(`${base}/landing/custom-seo-834`, { redirect: "manual" });
      assert.equal(redirect.status, 308);
      assert.equal(new URL(redirect.headers.get("location"), base).pathname, final.path);
      assert.equal((await fetch(`${base}${final.path}`)).status, 200);
    });

    await t.test("home and virtual-tour URL changes preserve page layouts and can be reset", async () => {
      const tour = seoState.pages.find((entry) => entry.sourcePath === "/virtual-tour");
      const renamed = await saveSeo(tour, seoFields(tour, { path: "/showroom-tour-834", metaTitle: "Showroom SEO 834" }));
      const html = await (await fetch(`${base}${renamed.path}`)).text();
      assert.match(html, /<title>Showroom SEO 834<\/title>/);
      assert.doesNotMatch(html, /aria-label="Search Window King"/);
      const home = seoState.pages.find((entry) => entry.sourcePath === "/");
      const movedHome = await saveSeo(home, seoFields(home, { path: "/welcome-834", metaTitle: "Homepage SEO 834" }));
      assert.equal((await fetch(base, { redirect: "manual" })).status, 308);
      assert.match(await (await fetch(`${base}${movedHome.path}`)).text(), /<title>Homepage SEO 834<\/title>/);
      const reset = await writeSeo("DELETE", { id: home.id, revision: seoState.revision });
      assert.equal(reset.status, 200); seoState = await reset.json();
      assert.equal((await fetch(base, { redirect: "manual" })).status, 200);
      assert.equal((await fetch(`${base}/welcome-834`, { redirect: "manual" })).status, 308);
    });

    await t.test("SEO reset, unpublishing and deletion preserve content and prevent stale resurrection", async () => {
      let page = seoState.pages.find((entry) => entry.id === customSeoId);
      page = await saveSeo(page, seoFields(page), { published: false });
      assert.equal((await fetch(`${base}${page.path}`)).status, 404);
      assert.equal((await fetch(`${base}/landing/custom-seo-834`)).status, 404);
      const staleRevision = seoState.revision;
      const deleted = await writeSeo("DELETE", { id: customSeoId, revision: seoState.revision });
      assert.equal(deleted.status, 200); seoState = await deleted.json();
      assert.equal((await writeSeo("PUT", { id: customSeoId, revision: staleRevision, fields: seoFields(page) })).status, 409);
      assert.equal((await fetch(`${base}${page.path}`)).status, 404);
      const reset = await writeSeo("DELETE", { id: contactSeoId, revision: seoState.revision });
      assert.equal(reset.status, 200); seoState = await reset.json();
      const oldAlias = await fetch(`${base}/reach-us-834`, { redirect: "manual" });
      assert.equal(oldAlias.status, 308);
      assert.equal(new URL(oldAlias.headers.get("location"), base).pathname, "/contact");
      const contact = await (await fetch(`${base}/contact`)).text();
      assert.match(contact, /<title>Window King \| Premium Window Solutions<\/title>/);
      assert.doesNotMatch(contact, /Custom contact meta description/);
      const admin = await (await fetch(`${base}/admin`, { headers: { "x-seo-source": "/terms" } })).text();
      assert.match(admin, /noindex/);
      assert.match(admin, /<title>Admin \| Window King<\/title>/);
    });

    const readContentSeo = (sourcePath, authorized = true) => fetch(`${base}/api/admin/seo/content?path=${encodeURIComponent(sourcePath)}`, { headers: authorized ? adminHeaders() : {} });
    const saveContentSeo = (sourcePath, fields, revision, extra = {}) => fetch(`${base}/api/admin/seo/content`, { method: "PUT", headers: { ...adminHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ sourcePath, fields, revision, ...extra }) });

    await t.test("inline blog SEO shares settings with the SEO module without changing blog content", async () => {
      const sourcePath = "/blog/seo-module-article";
      const before = (await (await readBlogs()).json()).posts.find((row) => row.post.slug === "seo-module-article");
      const loaded = await (await readContentSeo(sourcePath)).json();
      const central = (await (await readSeo()).json()).pages.find((page) => page.sourcePath === sourcePath);
      assert.equal(loaded.page.id, central.id);
      assert.deepEqual(seoFields(loaded.page), seoFields(central));
      const fields = seoFields(loaded.page, { path: "/articles/inline-blog-834", canonical: "https://windowking.in/articles/inline-blog-834", metaTitle: "Inline Blog SEO 834", metaDescription: "Inline blog description.", metaKeywords: "inline,blog" });
      const response = await saveContentSeo(sourcePath, fields, loaded.revision);
      assert.equal(response.status, 200);
      const saved = await response.json();
      assert.deepEqual(seoFields(saved.page), fields);
      assert.equal((await fetch(`${base}${sourcePath}`, { redirect: "manual" })).status, 308);
      const html = await (await fetch(`${base}${fields.path}`)).text();
      assert.match(html, /<title>Inline Blog SEO 834<\/title>/);
      assert.match(html, /Inline blog description/);
      assert.match(html, /content="inline,blog"/);
      assert.deepEqual((await (await readBlogs()).json()).posts.find((row) => row.post.slug === before.post.slug), before);
      seoState = await (await readSeo()).json();
      const synced = seoState.pages.find((page) => page.id === loaded.page.id);
      assert.deepEqual(seoFields(synced), fields);
      await saveSeo(synced, seoFields(synced, { metaTitle: "Updated From Main SEO 834" }));
      assert.equal((await (await readContentSeo(sourcePath)).json()).page.metaTitle, "Updated From Main SEO 834");
      assert.equal((await saveContentSeo(sourcePath, fields, loaded.revision)).status, 409);
    });

    await t.test("inline category and product SEO preserve catalogue data and use shared redirects", async () => {
      const before = (await (await fetch(`${base}/api/admin/products`, { headers: adminHeaders() })).json()).categories.find((row) => row.category.slug === "seo-series");
      const paths = ["/products/seo-series", `/products/seo-series/${before.category.products[0].slug}`];
      for (const [index, sourcePath] of paths.entries()) {
        const loaded = await (await readContentSeo(sourcePath)).json();
        const fields = seoFields(loaded.page, { path: index ? "/catalogue/inline-product-834" : "/catalogue/inline-category-834", canonical: index ? "https://windowking.in/catalogue/inline-product-834" : "https://windowking.in/catalogue/inline-category-834", metaTitle: `Inline Product SEO 834 ${index}`, metaDescription: `Inline product description ${index}`, metaKeywords: "product,local" });
        const response = await saveContentSeo(sourcePath, fields, loaded.revision);
        assert.equal(response.status, 200);
        const saved = await response.json();
        assert.equal((await fetch(`${base}${sourcePath}`, { redirect: "manual" })).status, 308);
        const html = await (await fetch(`${base}${fields.path}`)).text();
        assert.ok(html.includes(`<title>Inline Product SEO 834 ${index}</title>`));
        assert.ok(html.includes(`content="Inline product description ${index}"`));
        const current = (await (await readSeo()).json()).pages.find((page) => page.id === saved.page.id);
        assert.deepEqual(seoFields(current), fields);
      }
      const after = (await (await fetch(`${base}/api/admin/products`, { headers: adminHeaders() })).json()).categories.find((row) => row.category.slug === "seo-series");
      assert.deepEqual(after, before, "SEO updates must not edit products, images, features or the content revision");
    });

    await t.test("blog draft SEO stays private and activates automatically on publication", async () => {
      const created = await createBlog({ ...draftBlog.post, slug: "inline-private-draft-834", title: "Private Inline Draft 834", status: "draft" });
      assert.equal(created.status, 201);
      let blog = await created.json();
      const sourcePath = `/blog/${blog.post.slug}`;
      const loaded = await (await readContentSeo(sourcePath)).json();
      assert.equal(loaded.page.published, false);
      const fields = seoFields(loaded.page, { path: "/articles/private-inline-834", canonical: "https://windowking.in/articles/private-inline-834", metaTitle: "Private Inline SEO Title 834", metaDescription: "Private draft SEO description.", metaKeywords: "private,draft" });
      const saved = await saveContentSeo(sourcePath, fields, loaded.revision);
      assert.equal(saved.status, 200);
      assert.equal((await saved.json()).page.published, false);
      assert.equal((await fetch(`${base}${sourcePath}`)).status, 404);
      assert.equal((await fetch(`${base}${fields.path}`)).status, 404);
      assert.doesNotMatch(JSON.stringify(await (await fetch(`${base}/api/seo/routes`)).json()), /private-inline-834|inline-private-draft-834|Private Inline/);
      assert.doesNotMatch(await (await fetch(`${base}/sitemap.xml`)).text(), /private-inline-834|inline-private-draft-834/);
      assert.doesNotMatch(await (await fetch(base)).text(), /Private Inline/);
      const published = await saveBlog({ post: { ...blog.post, status: "published" }, revision: blog.revision });
      assert.equal(published.status, 200); blog = await published.json();
      assert.equal((await fetch(`${base}${sourcePath}`, { redirect: "manual" })).status, 308);
      assert.match(await (await fetch(`${base}${fields.path}`)).text(), /<title>Private Inline SEO Title 834<\/title>/);
      assert.equal((await (await readContentSeo(sourcePath)).json()).page.published, true);
      assert.equal((await saveBlog({ post: { ...blog.post, status: "draft" }, revision: blog.revision })).status, 200);
      assert.equal((await fetch(`${base}${fields.path}`)).status, 404);
      assert.doesNotMatch(JSON.stringify(await (await fetch(`${base}/api/seo/routes`)).json()), /private-inline-834|inline-private-draft-834/);
    });

    await t.test("inline SEO rejects unauthorized, invalid, stale and conflicting updates", async () => {
      assert.equal((await readContentSeo("/blog/seo-module-article", false)).status, 401);
      assert.equal((await fetch(`${base}/api/admin/seo/content`, { method: "PUT", body: "{}" })).status, 401);
      assert.equal((await readContentSeo("/contact")).status, 404);
      assert.equal((await readContentSeo("/blog/nonexistent-post")).status, 404);
      const loaded = await (await readContentSeo("/blog/seo-module-article")).json();
      assert.equal((await saveContentSeo(loaded.page.sourcePath, seoFields(loaded.page, { canonical: "javascript:alert(1)" }), loaded.revision)).status, 400);
      assert.equal((await saveContentSeo(loaded.page.sourcePath, seoFields(loaded.page, { path: "/contact" }), loaded.revision)).status, 409);
      assert.equal((await saveContentSeo(loaded.page.sourcePath, seoFields(loaded.page), loaded.revision, { published: false })).status, 400);
      const crossSite = await fetch(`${base}/api/admin/seo/content`, { method: "PUT", headers: { ...adminHeaders(), "sec-fetch-site": "cross-site" }, body: "{}" });
      assert.equal(crossSite.status, 403);
      assert.equal((await (await readContentSeo(loaded.page.sourcePath)).json()).revision, loaded.revision);
    });

    const combinedSave = (body, authorized = true, extra = {}) => fetch(`${base}/api/admin/blogs/save`, { method: "POST", headers: { ...(authorized ? adminHeaders() : {}), "Content-Type": "application/json", ...extra }, body: JSON.stringify(body) });
    let combined;
    await t.test("new blogs publish with SEO in one save, one H1 and an automatic canonical", async () => {
      const editor = await (await readBlogs()).json();
      const post = { ...draftBlog.post, slug: "combined-seo-blog-834", title: "Combined Blog 834", status: "published" };
      const fields = { path: "/articles/combined-seo-834", canonical: "", metaTitle: "Combined SEO Title 834", metaDescription: "Published together with the article.", metaKeywords: "combined,seo" };
      const response = await combinedSave({ post, revision: null, seo: fields, seoRevision: editor.seoRevision });
      assert.equal(response.status, 201, await response.clone().text()); combined = await response.json();
      assert.equal(combined.seo.canonical, editor.origin + fields.path);
      const page = await fetch(`${base}${fields.path}`);
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.match(html, /<title>Combined SEO Title 834<\/title>/);
      assert.ok(html.includes(`<link rel="canonical" href="${combined.seo.canonical}"`));
      assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1);
      assert.doesNotMatch(html, /WINDOW KING BLOGS/);
      assert.equal((await fetch(`${base}/blog/${post.slug}`, { redirect: "manual" })).status, 308);
      assert.deepEqual((await (await readBlogs()).json()).seoBySlug[post.slug], combined.seo);
      const central = (await (await readSeo()).json()).pages.find((entry) => entry.sourcePath === `/blog/${post.slug}`);
      assert.deepEqual(seoFields(central), combined.seo);
    });

    await t.test("combined blog save rejects invalid, stale and conflicting SEO before publication", async () => {
      const editor = await (await readBlogs()).json();
      const post = { ...draftBlog.post, slug: "combined-invalid-834", status: "published" };
      const body = { post, revision: null, seo: { ...combined.seo, path: "/articles/invalid-combined-834" }, seoRevision: editor.seoRevision };
      assert.equal((await combinedSave(body, false)).status, 401);
      assert.equal((await combinedSave(body, true, { "sec-fetch-site": "cross-site" })).status, 403);
      assert.equal((await combinedSave({ ...body, seo: { ...body.seo, canonical: "javascript:alert(1)" } })).status, 400);
      assert.equal((await combinedSave({ ...body, seo: { ...body.seo, path: "/contact" } })).status, 409);
      assert.equal((await combinedSave({ ...body, seoRevision: editor.seoRevision - 1 })).status, 409);
      assert.equal((await combinedSave({ ...body, post: { ...post, image: "/api/blogs/images/111111111111111111111111" } })).status, 400);
      assert.deepEqual(await (await readBlogs()).json(), editor);
      assert.equal((await fetch(`${base}/blog/${post.slug}`)).status, 404);
    });

    await t.test("canonical overrides stay editable and automatic canonicals follow changed URLs", async () => {
      let editor = await (await readBlogs()).json();
      const custom = "https://windowking.in/preferred-article";
      let response = await combinedSave({ post: combined.settings.post, revision: combined.settings.revision, seo: { ...combined.seo, canonical: custom }, seoRevision: editor.seoRevision });
      assert.equal(response.status, 200, await response.clone().text()); combined = await response.json();
      assert.ok((await (await fetch(`${base}${combined.seo.path}`)).text()).includes(`<link rel="canonical" href="${custom}"`));
      editor = await (await readBlogs()).json();
      response = await combinedSave({ post: combined.settings.post, revision: combined.settings.revision, seo: { ...combined.seo, path: "/articles/combined-moved-834", canonical: "" }, seoRevision: editor.seoRevision });
      assert.equal(response.status, 200); combined = await response.json();
      assert.equal(combined.seo.canonical, editor.origin + "/articles/combined-moved-834");
      assert.equal((await fetch(`${base}/articles/combined-seo-834`, { redirect: "manual" })).status, 308);
      const html = await (await fetch(`${base}${combined.seo.path}`)).text();
      assert.ok(html.includes(`<link rel="canonical" href="${combined.seo.canonical}"`));
      assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1);
      assert.equal((await combinedSave({ post: combined.settings.post, revision: combined.settings.revision - 1, seo: combined.seo, seoRevision: combined.seoRevision })).status, 409);
    });

    await t.test("draft SEO is saved before publication and staged SEO stays hidden until activation", async () => {
      let editor = await (await readBlogs()).json();
      const post = { ...draftBlog.post, slug: "combined-draft-834", status: "draft" };
      const fields = { ...combined.seo, path: "/articles/combined-draft-834", canonical: "", metaTitle: "Combined private draft 834" };
      let response = await combinedSave({ post, revision: null, seo: fields, seoRevision: editor.seoRevision });
      assert.equal(response.status, 201); let saved = await response.json();
      assert.equal((await fetch(`${base}${fields.path}`)).status, 404);
      assert.doesNotMatch(await (await fetch(`${base}/sitemap.xml`)).text(), /combined-draft-834/);
      editor = await (await readBlogs()).json();
      response = await combinedSave({ post: { ...saved.settings.post, status: "published" }, revision: saved.settings.revision, seo: saved.seo, seoRevision: editor.seoRevision });
      assert.equal(response.status, 200); saved = await response.json();
      assert.match(await (await fetch(`${base}${fields.path}`)).text(), /<title>Combined private draft 834<\/title>/);
      const raw = await db.collection("site_seo").findOne({ _id: "seo" });
      const record = raw.pages.find((entry) => entry.sourcePath === `/blog/${post.slug}`);
      const previous = { ...record }; delete previous.activation;
      await db.collection("site_seo").updateOne({ _id: "seo" }, { $set: { pages: raw.pages.map((entry) => entry.id === record.id ? { ...record, metaTitle: "Pending title must stay hidden", activation: { token: "not-yet-committed", previous } } : entry) } });
      assert.match(await (await fetch(`${base}${fields.path}`)).text(), /<title>Combined private draft 834<\/title>/);
      assert.equal((await (await readBlogs()).json()).seoBySlug[post.slug].metaTitle, "Combined private draft 834");
      await db.collection("site_seo").updateOne({ _id: "seo" }, { $set: { pages: raw.pages } });
    });

    await t.test("legacy publication gets an automatic canonical without SEO setup", async () => {
      assert.equal((await createBlog({ ...draftBlog.post, slug: "automatic-canonical-834", status: "published" })).status, 201);
      const editor = await (await readBlogs()).json();
      const html = await (await fetch(`${base}/blog/automatic-canonical-834`)).text();
      assert.ok(html.includes(`<link rel="canonical" href="${editor.origin}/blog/automatic-canonical-834"`));
      assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1);
    });

    await t.test("all image upload modules enforce WebP output below 100 KB before storage", async () => {
      const { randomBytes } = await import("node:crypto");
      const image = await sharp(randomBytes(900 * 600 * 3), { raw: { width: 900, height: 600, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
      assert.ok(image.length > 100_000);
      const modules = [
        ["/api/admin/blogs/images", "blog_images"], ["/api/admin/products/images", "product_images"],
        ["/api/admin/projects/images", "project_images"], ["/api/admin/home/hero/images", "hero_images"],
        ["/api/admin/testimonials/images", "testimonial_images"], ["/api/admin/clients/logos", "client_logos"],
        ["/api/admin/footer/logo", "footer_images"],
      ];
      for (const [endpoint, collection] of modules) {
        const response = await fetch(`${base}${endpoint}`, { method: "POST", headers: { ...adminHeaders(), "Content-Type": "image/jpeg" }, body: image });
        assert.equal(response.status, 201, `${endpoint}: ${await response.clone().text()}`);
        const value = await response.json();
        const url = value.imageUrl || value.logoUrl;
        const served = await fetch(`${base}${url}`);
        assert.equal(served.headers.get("content-type"), "image/webp");
        const data = Buffer.from(await served.arrayBuffer());
        assert.ok(data.length <= 100_000, endpoint);
        assert.equal((await sharp(data).metadata()).format, "webp");
        const saved = await db.collection(collection).findOne({ _id: new (await import("mongodb")).ObjectId(url.split("/").pop()) });
        assert.deepEqual(Buffer.from(saved.data.value()), data);
      }
      const legacyImage = await fetch(`${base}/images/banner/banner1.png`);
      assert.equal(legacyImage.status, 200);
      assert.match(legacyImage.headers.get("content-type"), /image\/webp/);
      assert.ok((await legacyImage.arrayBuffer()).byteLength <= 100_000);
    });

    await t.test("password changes validate input, throttle attempts, and revoke all sessions", async () => {
      const newPassword = "Updated-admin-password-2026!";
      const updatePassword = (body, suppliedToken = token, extraHeaders = {}) => fetch(`${base}/api/admin/password`, {
        method: "PUT", headers: { "Content-Type": "application/json", ...(suppliedToken ? { Authorization: `Bearer ${suppliedToken}` } : {}), ...extraHeaders }, body: JSON.stringify(body),
      });
      const valid = { currentPassword: password, newPassword, confirmPassword: newPassword };
      assert.equal((await fetch(`${base}/admin/password`)).status, 200);
      assert.equal((await updatePassword(valid, null)).status, 401);
      assert.equal((await updatePassword(valid, token, { "sec-fetch-site": "cross-site" })).status, 403);
      for (const body of [null, {}, { ...valid, newPassword: "short", confirmPassword: "short" }, { ...valid, confirmPassword: "mismatch" }, { ...valid, newPassword: "x".repeat(257) }]) {
        assert.equal((await updatePassword(body)).status, 400);
      }
      assert.equal((await updatePassword({ ...valid, currentPassword: "incorrect" })).status, 400);
      assert.equal((await updatePassword({ currentPassword: password, newPassword: password, confirmPassword: password })).status, 400);
      for (let attempt = 0; attempt < 3; attempt++) assert.equal((await updatePassword({ ...valid, currentPassword: "incorrect" })).status, 400);
      const limited = await updatePassword(valid);
      assert.equal(limited.status, 429);
      assert.ok(Number(limited.headers.get("retry-after")) > 0);
      assert.equal((await db.collection("admins").findOne({ _id: account._id })).passwordHash, account.passwordHash);
      await db.collection("admin_login_limits").updateOne({ _id: `password-change:${account._id}` }, { $set: { lockedUntil: new Date(0) } });
      const otherToken = (await (await auth("testadmin", password)).json()).token;
      const response = await updatePassword(valid);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control"), /no-store/);
      const updated = await db.collection("admins").findOne({ _id: account._id });
      assert.ok(updated.passwordHash.startsWith("scrypt:"));
      assert.notEqual(updated.passwordHash, account.passwordHash);
      assert.notEqual(updated.passwordHash, newPassword);
      assert.equal((await session(token)).status, 401);
      assert.equal((await readHero()).status, 401);
      assert.equal((await saveHero(hero)).status, 401);
      assert.equal((await uploadHero("image")).status, 401);
      assert.equal((await readTestimonials()).status, 401);
      assert.equal((await saveTestimonials(testimonialSettings)).status, 401);
      assert.equal((await uploadTestimonial("file")).status, 401);
      assert.equal((await readClients()).status, 401);
      assert.equal((await saveClients(clientSettings)).status, 401);
      assert.equal((await uploadClientLogo("file")).status, 401);
      assert.equal((await readBlogs()).status, 401);
      assert.equal((await saveBlog(draftBlog, draftBlog.post.slug, false)).status, 401);
      assert.equal((await uploadBlog("file")).status, 401);
      assert.equal((await previewBlog("<p>Text</p>")).status, 401);
      assert.equal((await readSeo()).status, 401);
      assert.equal((await readContentSeo("/blog/seo-module-article")).status, 401);
      assert.equal((await writeSeo("PUT", {})).status, 401);
      assert.equal((await session(otherToken)).status, 401);
      assert.equal(await db.collection("admin_sessions").countDocuments({ adminId: account._id }), 0);
      assert.equal((await auth("testadmin", password)).status, 401);
      password = newPassword;
      const signedIn = await auth("testadmin", password);
      assert.equal(signedIn.status, 200);
      token = (await signedIn.json()).token;
      assert.equal((await session(token)).status, 200);
    });

    await t.test("logout revokes the server session; expired sessions fail immediately", async () => {
      const response = await fetch(`${base}/api/admin/auth`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      assert.equal(response.status, 200);
      assert.equal((await session(token)).status, 401);
      assert.equal((await fetch(`${base}/api/admin/contact/enquiries`, { headers: adminHeaders() })).status, 401);
      assert.equal((await fetch(`${base}/api/admin/contact/map`, { headers: adminHeaders() })).status, 401);
      assert.equal((await fetch(`${base}/api/admin/footer`, { headers: adminHeaders() })).status, 401);
      assert.equal((await writeFooter(footer)).status, 401);
      assert.equal((await uploadLogo("file")).status, 401);
      assert.equal((await uploadProject("file")).status, 401);
      assert.equal((await fetch(`${base}/api/admin/projects`, { headers: adminHeaders() })).status, 401);
      assert.equal((await removeProject("residential", 0)).status, 401);
      assert.equal((await uploadCatalog("file")).status, 401);
      assert.equal((await fetch(`${base}/api/admin/products`, { headers: adminHeaders() })).status, 401);
      assert.equal((await deleteCatalog("upvc", 0)).status, 401);
      const login = await auth("testadmin", password);
      const nextToken = (await login.json()).token;
      await db.collection("admin_sessions").updateOne({ _id: createHash("sha256").update(nextToken).digest("hex") }, { $set: { expiresAt: new Date(Date.now() - 1) } });
      assert.equal((await session(nextToken)).status, 401);
    });

    await t.test("concurrent failures cannot skip the lockout", async () => {
      await db.collection("admin_login_limits").updateOne({ _id: "admin-login" }, { $set: { failures: 0, lockedUntil: new Date(0) } });
      const responses = await Promise.all(Array.from({ length: 5 }, () => auth("testadmin", "wrong")));
      assert.equal(responses.filter((response) => response.status === 401).length, 2);
      assert.equal(responses.filter((response) => response.status === 429).length, 3);
      const limit = await db.collection("admin_login_limits").findOne({ _id: "admin-login" });
      assert.equal(limit.failures, 3);
    });

    await t.test("malformed requests and cross-site login are rejected", async () => {
      const malformed = await fetch(`${base}/api/admin/auth`, { method: "POST", body: "null" });
      assert.equal(malformed.status, 400);
      const oversized = await fetch(`${base}/api/admin/auth`, { method: "POST", body: "x".repeat(5000) });
      assert.equal(oversized.status, 400);
      const crossSite = await fetch(`${base}/api/admin/auth`, { method: "POST", headers: { "sec-fetch-site": "cross-site" }, body: JSON.stringify({ username: "testadmin", password }) });
      assert.equal(crossSite.status, 403);
    });

    await t.test("database outages return an error instead of reporting an enquiry as saved", async () => {
      await mongo.stop();
      const response = await submitEnquiry(enquiry);
      assert.equal(response.status, 503);
      assert.match((await response.json()).message, /couldn't save/);
      const heroUnavailable = await fetch(`${base}/api/home/hero`);
      assert.equal(heroUnavailable.status, 503);
      assert.equal((await heroUnavailable.json()).slides, undefined, "An outage does not report default slides as saved content");
      const testimonialsUnavailable = await fetch(`${base}/api/testimonials`);
      assert.equal(testimonialsUnavailable.status, 503);
      assert.equal((await testimonialsUnavailable.json()).reviews, undefined);
      const clientsUnavailable = await fetch(`${base}/api/clients`);
      assert.equal(clientsUnavailable.status, 503);
      assert.equal((await clientsUnavailable.json()).clients, undefined);
      const blogsUnavailable = await fetch(`${base}/api/blogs`);
      assert.equal(blogsUnavailable.status, 503);
      assert.equal((await blogsUnavailable.json()).posts, undefined);
      const seoUnavailable = await fetch(`${base}/api/seo/routes`);
      assert.equal(seoUnavailable.status, 503);
      assert.equal((await fetch(base)).status, 503);
    });
  } finally {
    if (server && server.exitCode === null) {
      const stopped = once(server, "exit");
      server.kill();
      await stopped;
    }
    await client.close();
    await mongo.stop();
  }
});
