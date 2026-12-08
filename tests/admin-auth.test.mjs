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
