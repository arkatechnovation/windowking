# Admin setup

1. Set `MONGODB_URI` and `MONGODB_DB` in the provided `.env` for your MongoDB instance (local MongoDB or Atlas). `.env` stays out of git; `.env.example` provides the same placeholders for other deployments.
2. Run `npm run admin:create`, enter an admin username, and save the generated password. The setup command creates the single admin account, a unique username index, and an expiring session index. It never overwrites an existing account.
3. Run the app and sign in at `/admin`. Successful login opens `/admin/dashboard`. Use HTTPS in production. Set the same environment variables on the deployment server and allow its connection in MongoDB.

The database user needs read/write and index-creation permissions on the configured database. No credentials ship in the repository. Existing website URLs and public metadata are unchanged. Only admin routes have `noindex, nofollow` metadata.

Development and production builds use Next.js Webpack mode because Turbopack's MongoDB external-package linking requires Windows symlink privileges on this workstation.

`DNS_SERVERS=1.1.1.1,8.8.8.8` configures Node's DNS resolver before MongoDB connects, in both the app and `admin:create`. This applies to DNS SRV/TXT queries used by `mongodb+srv://` connection strings. It affects the server process's DNS resolution APIs, not operating-system DNS settings or domain nameserver records. Leave it blank to use system DNS (for example, with private network resolvers). Restart the app after changing it.

## Authentication behavior

- Passwords are stored as salted scrypt hashes in `admins`.
- After login, select **Change password** in the sidebar (`/admin/password`). Enter the current password, a new password of 12 to 256 characters, and its confirmation. The new password must differ from the current one. A successful change revokes all admin sessions and asks you to sign in again. Password change submissions allow five attempts per account per 15 minutes. The original generated password cannot be recovered from its hash.
- Three consecutive incorrect credential submissions lock this single-admin login for 15 minutes. This includes incorrect usernames. Attempts and the lock deadline live in `admin_login_limits`, shared across browsers and app instances. Correct credentials cannot bypass an active lock. A successful login or an expired lock resets the failure sequence. Malformed requests do not count as credential submissions.
- The countdown reads the server lock deadline; refreshing the page, clearing browser storage, or restarting the application does not clear the lock. While locked, additional attempts do not extend the deadline.
- Random session tokens are held in **sessionStorage**, never localStorage or a shared login cookie. MongoDB stores only the SHA-256 token hash. Each protected API must call `readAdminSession(request)` from `lib/admin-auth.ts` before returning private data. Dashboard markup is a public shell; private identity is fetched only from the protected session endpoint.
- A regular new tab has no session and must sign in. Refreshing the same tab preserves login. Closing a normal tab discards its storage; abandoned server sessions expire after eight hours. Browsers can restore sessionStorage when restoring closed tabs, and duplicating a tab can copy it. Browsers provide no reliable close-only event distinct from refresh, so immediate server revocation on tab closure cannot be guaranteed. Use **Sign out** for immediate server revocation; logout deletes the MongoDB session and clears tab storage. Opening links to the website uses `noopener` to avoid copying tab storage.
- Sessions expire after eight hours, even if active. The dashboard revalidates on focus, page restoration, and every 30 seconds. APIs always enforce expiration on each request, independent of MongoDB TTL cleanup timing.
- Authentication responses are never cached. Missing database configuration or a failed database connection denies access.

## Home module

Open **Home** in the admin sidebar (`/admin/home`) to manage only hero section slides. The four original banner images remain the defaults until saved. Add a slide by uploading an image, preview existing slides, replace images, move slides up/down, or delete a slide after confirmation. **Save hero slides** publishes the entire draft; **Discard draft** restores the last saved version. **Reload saved slides** fetches the latest saved version, confirming before discarding edits. Stale drafts cannot overwrite a newer save.

Uploads accept non-animated PNG, JPG, and WebP up to 5 MB and 24 megapixels, with at most 20 slides. Images are validated and re-encoded as WebP, stored in `hero_images`; slide order lives in `home_hero`. Replaced or discarded image assets are retained for cached references and other drafts. An empty saved list stays empty. The public hero loads saved slides on page load and window focus, retaining the last available slides if loading fails. The existing layout, six-second rotation, transitions, overlay, and showroom button remain unchanged. No other homepage sections are editable through this module.

## Navbar module

Open **Navbar** in the admin sidebar (`/admin/navbar`). Create and publish a page in **SEO**, then choose **Add page** under About Us, Products, Why Window King, or Projects. Select the published website page and enter its **Dropdown display name**. The display name affects only that navigation link; page headings, content, SEO titles and URLs are unchanged. Move links up/down, change their dropdown, or remove them, then choose **Save navbar** to publish to desktop and mobile.

Additional links appear above the existing dropdown items. New links start at the top and can be reordered with Up/Down. Links use stable page IDs and automatically follow URL changes made in SEO. Draft, deleted and unavailable pages are hidden publicly; their saved navbar entries remain available for removal or reassignment. Reload saved links to refresh the page list after creating pages in SEO. Concurrent saves are protected by revision checks. Navbar settings are stored separately in `site_navbar`; no SEO records are modified when saving the navbar. Run `npm run test:navbar` for isolated MongoDB integration coverage and validation tests.

Custom SEO pages use a title banner and a content/image layout. The first image in page content is displayed in the right column and as the banner background; remaining images stay inline. The admin preview uses the same layout. Custom SEO pages have a solid navbar from the first render.

## Testimonials module

Open **Testimonials** in the admin sidebar (`/admin/testimonials`). Create a review with a name, role/designation, review text, rating (1–5), category, and optional photo. Select **Client testimonials** or **Google reviews** to choose its homepage tab. **Create testimonial** / **Save testimonial** publishes the entry. **Edit** updates it; **Delete** asks for confirmation before removing it. The **Move to category** selector on each saved review publishes a category change immediately. Google reviews are managed manually; choosing this category does not verify or import a review from Google.

The six original reviews remain defaults until the first edit. Deleted defaults stay deleted, and empty categories show an empty state. The public section refreshes saved content on page load and window focus, preserving its last available content during outages. Stale saves cannot overwrite another admin's changes; reload the saved reviews to continue. Photos accept non-animated PNG, JPG, or WebP up to 5 MB and 24 megapixels, use the existing image validation pipeline, and live in `testimonial_images`. Review content lives in `site_testimonials`. Unused image assets are retained for drafts and cached references.

The admin login, sidebar, dashboard, editors, controls, and focus indicators use the website's purple (`#362A71`) and orange (`#F85A21`) palette.

## Clients module

Open **Clients** in the admin sidebar (`/admin/clients`). **Add client** creates an entry with a required client name and uploaded logo. **Create client** / **Save client** publishes it. **Edit** changes the name or replaces the logo. **Delete** asks for confirmation before removing the client and its homepage logo. Client names appear only in admin; the public API returns only IDs and logo paths, and the homepage renders no client names, captions, tooltips, or name-based alt text.

The existing five placeholder logos remain defaults until the first save. The Clientele heading, copy, View All link, colors, logo cards, and marquee timing remain unchanged. Saved logos load on page load and window focus. Empty saved lists stay empty; failures retain the last available logos. Stale saves cannot overwrite another admin's changes; use **Reload saved clients** to fetch the latest version. Logos accept non-animated PNG, JPG, or WebP up to 5 MB and 24 megapixels, preserving transparency when applicable. Data lives in `site_clients` and `client_logos`. Unused image assets are retained for drafts and cached references. Maximum 200 clients.

## Blogs module

Open **Blogs** in the admin sidebar (`/admin/blogs`). Create, read, edit, and delete posts; manage title, fixed URL slug, category, publication date, short summary, cover image, and description. **Draft** posts are private to admin. Choose **Published**, then **Save and publish** to publish immediately. The date controls ordering and display, not scheduling. Existing blog URLs and metadata remain defaults until edited. Updating a title keeps its URL fixed. Reading time is calculated from the description when saved.

The description editor supports headings, bold/italic/underline/strikethrough, fonts, sizes, colors, highlights, paragraph alignment, bulleted/numbered lists, quotes, code blocks, inline code, links, horizontal lines, uploaded inline images, tables with row/column and merge/split controls, undo/redo, word/character counts, and full screen editing (Escape exits). **Preview** renders a sanitized draft without publishing. The editor loads only inside admin. Covers and inline images use non-animated PNG/JPG/WebP uploads up to 5 MB and 24 megapixels. HTML is sanitized on the server; scripts, event handlers, unsafe URLs, unsupported embeds and external inline images are removed.

Published posts appear on `/blog`, `/blog/{slug}`, the homepage Latest Blogs section (latest four), and navigation search. The homepage renders the current published summaries on the server. Draft or deleted posts return 404 at their public URL. Deleting built-in posts does not restore defaults; empty lists remain empty. Tombstones preserve versions, so stale drafts cannot revive deleted posts. A deleted slug can be explicitly reused through Add blog. Stale writes are rejected; reload saved blogs before continuing. Data lives in `blog_posts` and `blog_images`. Uploaded images publish with the saved post and unused assets are retained for drafts and cached references. Public image URLs themselves are readable once uploaded.

## SEO module

**Blogs** and **Products** include an **SEO settings** panel with URL path, canonical, meta title, meta description and keywords. In Blogs, the panel is available immediately when adding an article, beside the content on wide screens. **Save draft** and **Save and publish** save content and SEO together. Canonicals fill automatically from the website origin and public URL; edit the field for an override or choose **Use automatic canonical** to restore it. Individual blog pages display the article title once as their H1, without the generic page banner.

Products include both category and individual product SEO. Save a new product/category once to enable its panel, then use **Save SEO** independently of the content save. **Reload SEO** reads shared settings and **Discard SEO changes** reverts unsaved edits. Both modules share records, redirects, validation and revision checks with the main SEO module. Blog draft SEO stays private; publishing activates it and unpublishing hides its routes again. The content identifier stays fixed while its public SEO URL can change.

Open **SEO** in the admin sidebar (`/admin/seo`). The inventory includes every current named public page: Home, About pages, Contact, Virtual Tour, legal pages, standalone information pages, product categories/products, project categories, and published blog articles. Product, project and published blog pages are discovered from their saved content when the inventory reloads. Admin/API/system routes remain protected and are not SEO targets. SEO overrides belonging to deleted or unpublished source content are labeled unavailable; they cannot publish that source content.

Manage **Slug / URL path**, **Canonical URL**, **Meta title**, **Meta description**, and **Meta keywords**. Titles are used exactly as entered; the site name is not appended a second time. Blank titles/descriptions use the existing page defaults. Blank canonical and keyword fields omit those tags. Canonical URLs must be full HTTP(S) URLs, without credentials or fragments. Meta fields are rendered by Next.js on actual public pages, including client-rendered Contact, About layout pages, and dynamic product/project/blog routes.

**Save SEO** applies changes without rebuilding. Changing a URL makes the original and previous URLs return a 308 redirect directly to its latest URL, preserving query parameters. Redirect responses use `no-store` so later URL changes or resets do not leave browser-cached redirect loops. Existing page content and navigation layouts stay attached to their original source routes. Native URLs and old redirects stay reserved for their page; collisions and system paths are rejected. New blogs, products and project categories also cannot claim a reserved SEO URL. **Reset SEO** restores an existing page's original URL and metadata while retaining redirects from previous URLs. It does not delete its content. Reload website pages after a stale-save conflict; draft edits are preserved until discarded.

**Add SEO page** creates a new page with a heading, URL, meta fields, rich text content and Draft/Published status. The editor and validated image uploads share the blog media pipeline. Draft URLs return 404 and are excluded from the public route map and sitemap. Publishing creates a real page at its configured URL, including nested paths. Internal rendering URLs are blocked from direct access. **Delete page** removes a custom SEO page; existing website pages can only have their SEO reset. Content is sanitized on save and render. Settings, URL aliases and custom page content are saved atomically in `site_seo` with a shared revision; concurrent stale writes cannot partially change routing or metadata.

`/sitemap.xml` lists current public URLs (including published SEO pages and changed URLs), excluding drafts, unavailable sources, redirects and protected routes. `/robots.txt` points to the sitemap and disallows admin/API/internal content routes. Set optional `SITE_URL` to the production origin for sitemap/robots and automatic blog canonicals; otherwise their origin comes from the incoming request. Blog canonicals are automatic unless overridden; other pages retain their explicit canonical settings.

### SEO routes behind Apache / Passenger

SEO pages must reach the running Next.js application, using the same MongoDB
database configured in the admin panel. Apache terminates HTTPS and must overwrite
`X-Forwarded-Proto` with the original request scheme.

Keep `skipProxyUrlNormalize: true` in `next.config.ts`. SEO rewrites deliberately
use the original `request.url` so Next keeps loopback rewrites in-process. Using
`request.nextUrl.clone()` can change `127.0.0.1` to `localhost`, causing Next to
attempt HTTPS against its internal plain-HTTP port and return a 500 error.
Public redirects use the known website host without leaking the internal port.

After uploading changes to `next.config.ts`, `proxy.ts`, and `lib/canonical-url.ts`,
run `npm run build` on the server and restart the Node.js/Passenger application.
Uploading source files without rebuilding/restarting does not update production.
Verify the public SEO page itself, including direct loads and navbar navigation;
the SEO routes API can work even when an internal rewrite fails.

Run `npm run test:seo-proxy` to test custom pages, nested paths, renamed native
pages, RSC navigation, alias redirects, and private-route protection behind a
simulated TLS reverse proxy. The test uses a temporary database.

## Contact module

Open **Contact** in the admin navigation, or go to `/admin/contact` after signing in.

- **Enquiries** lists contact form submissions with name, phone, requirement, full message, and submission time, newest first. Use Refresh to fetch new enquiries and Previous/Next to browse all results (20 per page). Only authenticated admins can read them. Existing submissions made before this module was installed cannot be recovered: the previous form did not store messages.
- **Map location** accepts a full Google Maps place/search URL or the iframe `src` URL from Google Maps → Share → Embed a map. Use Preview URL, then Save map location. Short share links must first be opened in a browser to obtain their full location URL. Only approved HTTPS Google Maps hosts are accepted; the server never fetches pasted URLs. The saved location also updates the directions link. The text address remains as written on the page.
- The public `/contact` URL and existing metadata are unchanged. Form success is shown only after MongoDB saves the enquiry; failures keep the entered fields available for retry. Saved map settings are fetched on page load and when the page regains focus. If settings are unavailable, the original showroom map remains visible.
- Data lives in `contact_enquiries`, `contact_settings`, and `contact_rate_limits`. Indexes are initialized on first use. Public submissions allow five valid enquiries per IP per ten-minute window. Configure the deployment reverse proxy to overwrite `x-real-ip`/`x-forwarded-for` headers; if neither header is available, requests share a single fallback quota.

## Footer module

Open **Footer** in the admin sidebar, or go to `/admin/footer` after signing in.

- Upload a company logo, and manage its link and description, company description, section headings, useful links, contact details, subscription text and email form settings, social links, location links, and What's New announcements.
- **Logo image** accepts non-animated PNG, JPG, and WebP files up to 2 MB and 16 megapixels. Uploads require an admin session. The server validates and re-encodes image pixels, removes metadata, preserves transparency, and limits dimensions to 1600 × 800. Image bytes are stored in MongoDB (`footer_images`) and served through a public image endpoint; no filesystem upload folder or external storage credentials are needed. Choose a file to upload and preview it, then **Save footer** to publish. **Remove logo** clears the draft image; save to remove it from the website. Discarding a draft restores the saved logo. Replaced or discarded upload assets are retained so existing drafts and cached references keep working. Existing saved logo paths remain supported, but the editor no longer asks for an image URL.
- Use **Add**, **Remove**, and the ordering arrows for repeated items. Clear optional text or image fields to remove their content. Clear a section heading and remove all its items to hide that section. Remove every announcement to hide the scrolling strip. Disable the subscription form to hide it independently from its text and social links.
- **Preview** shows a draft without publishing it. **Save footer** publishes all changes together to MongoDB (`site_footer`). **Discard draft** returns to the last loaded or saved content. Changes from another tab are detected; stale drafts cannot overwrite a newer save. A failed save preserves the draft and leaves the published content intact.
- The Quality / Service / Trust strip, fixed copyright, developer credit, and floating WhatsApp button from the supplied image are excluded from the editable schema. The API rejects attempts to add protected or unsupported fields. The fixed strip's markup and floating WhatsApp component remain unchanged.
- The subscription form's optional action URL accepts a POST field named `email` for an existing newsletter provider or endpoint. This module does not create a newsletter service or subscriber database. Without an action URL, the form asks visitors to contact the company for updates and does not claim they have subscribed.
- Defaults preserve the previous footer until the first save. An intentionally empty saved section stays empty. The public footer loads saved settings on page load, navigation, and window focus; it retains its current content or defaults if MongoDB cannot be reached. Existing page URLs and metadata are unchanged.

## Projects module

Open **Projects** in the admin sidebar, or go to `/admin/projects` after signing in.

- Select a category to edit its details and gallery. Existing Residential, Commercial, Gallery, and Completed category URLs remain unchanged unless the admin explicitly deletes that category. Their original content is used until that category is saved to MongoDB (`project_categories`).
- **New category** creates a category with a unique URL slug. The slug cannot be changed after creation, protecting existing links. New categories appear on `/projects`, the home Projects section, desktop/mobile navigation, and site search. They are available immediately without rebuilding the application.
- Upload up to 20 PNG, JPG, or WebP images per batch, up to 5 MB per file and 24 megapixels. Images are validated, stripped of metadata, resized within 2560 × 1920, and saved as WebP in MongoDB (`project_images`). Each category supports up to 200 images; the public gallery displays all of them.
- Use **Replace image**, **Remove image**, and **Set as cover** for gallery management. Replacing or removing the cover automatically updates the cover selection. **Save category** publishes the draft; **Discard draft** restores saved content. Uploading files alone does not publish changes. Save/discard changes before switching categories. Stale saves from another tab are rejected.
- **Delete category**, beside New category, opens a confirmation for the selected category, including built-in categories. Confirming immediately removes it from project listings, navigation, and its public URL (which returns 404). Image assets used by other categories remain intact. Deleted records are retained internally so defaults cannot reappear and stale drafts cannot revive a deleted category. A category can be explicitly recreated through New category using the same slug; its version continues so old drafts remain invalid. Deleting every category leaves an empty project list and the New category control remains available.
- Before database configuration the public project pages retain their original defaults. Once MongoDB is configured, a database outage fails project-page reads rather than restoring potentially deleted default categories.
- Image removal affects only the selected category. Shared original images and old uploaded assets are retained so other categories, drafts, and cached references keep working. Empty galleries stay empty after saving. Original category titles and metadata are unchanged until explicitly edited by the admin; existing public URLs and unrelated metadata remain unchanged.

## Products module

Open **Products** in the admin sidebar, or go to `/admin/products`.

- Select a category to read or edit it, use **New category** to create one, or **Delete category** to remove it after confirmation. Category fields include name, navigation label, URL slug (fixed after creation), material/range label, description, and uploaded cover image. Existing uPVC and Aluminium categories and product URLs are defaults until explicitly edited or deleted.
- The selected category lists its products. Use **Add product**, **Edit**, and **Delete** for product CRUD. Product fields include name, immutable URL slug, type (Window, Door, Other), description, up to 12 features, gallery/cover images, and optional system diagram images. Product slugs are unique within a category; the same slug may be used in different categories. Existing names can change while their saved slugs and URLs stay fixed. Products are managed within their selected category; moving between categories is not supported.
- Category and product forms have **Save** and **Discard draft** controls. Images upload into draft state and are published only after saving. Save or discard before switching editors. Uploads accept non-animated PNG, JPG, and WebP up to 5 MB and 24 megapixels, resized within 2560 × 1920 and stored as WebP in MongoDB (`product_images`). A product supports 20 gallery images and 3 system diagram images. Categories support 100 products.
- Category metadata and its products are stored together in `product_categories` with version checks, preventing stale drafts from overwriting changes. Deleting a product removes only that product's route and category listing. Deleting a category removes all its products' pages as well. Deleted category records are retained internally to prevent original defaults or stale saves reviving them. New category can explicitly recreate a deleted slug with a new version. Image assets remain available to other entries and cached references.
- The public catalogue index is `/products`; existing category and detail routes retain `/products/{category}` and `/products/{category}/{product}`. New entries work without rebuilding. Navigation, search, and the home Product Range load the current catalogue. Existing metadata titles/descriptions are preserved by default and reflect explicit admin edits. Standalone marketing pages and unrelated metadata are unchanged.

## Performance and image delivery

Public photos and logos are served as compressed WebP files with responsive variants. The generated map in `lib/generated/image-assets.json` preserves old image URLs through rewrites, so saved content does not need a URL migration. Original files are retained for compatibility and regeneration. Run `npm run images:optimize` when replacing source images; unavailable external URLs remain unchanged. Panorama WebP assets retain a larger 300 KB budget to preserve 360-degree detail.

New image uploads in Blogs, SEO content, Products, Projects, Hero slides, Testimonials, Clients and Footer are compressed in the browser before transfer. The server independently validates the image and encodes a WebP of at most **100,000 bytes** before storing it. Existing input limits remain 5 MB / 24 megapixels (2 MB / 16 megapixels for Footer). Compression preserves aspect ratio and transparency, adjusting quality and then dimensions when necessary. Uploaded assets continue to use immutable public URLs.

The public shell and homepage render saved content on the server. Client providers reuse that initial data and refresh on navigation or window focus. Blog lists use summary projections instead of loading and sanitizing article bodies. The first hero image is prioritized; later slides preload separately. Below-fold images load lazily. Gallery slider code and styles load as the gallery approaches the viewport; its existing fixed-height first slide stays rendered while loading. Animation features share one initialization pass; hero fades and zoom transitions run in CSS. Public content, section classes, ordering and dimensions are preserved.

The 360-degree page uses a small equirectangular panorama shader instead of loading the full general-purpose 3D engine. The initial camera (yaw/pitch zero, zoom 5, 30 to 90 degree FOV), photo, existing viewer control SVGs and CSS are retained. Rendering runs in an OffscreenCanvas worker where supported, with a normal-canvas fallback. Dragging, inertial movement, touch/pinch, wheel zoom, zoom slider/buttons, keyboard controls in fullscreen, and fullscreen remain available. The renderer draws only when the camera or size changes. The original viewer CSS and icon license/attribution remain included.

To measure production performance without interfering with the developer server, set `NEXT_BUILD_DIR=.next-performance` for both `npm run build` and `npm start -- --hostname 127.0.0.1 --port 3100`. Run `npm run audit:performance -- http://127.0.0.1:3100 optimized` for standard mobile and desktop Lighthouse reports in `artifacts/performance`. Measure with builds and tests idle; repeat on the deployed production URL because host latency and device conditions affect the scores. The regular development server includes compilation and debugging work and is not suitable for Lighthouse measurements. On this Windows test machine, GPU screenshot readback can cause long native-driver stalls in headless Chrome. Use the optional --software-rendering audit flag for a consistent software-rendering comparison with the original baseline; the default audit uses normal graphics acceleration. Rendering mode is a benchmark setting and does not change website code or disable hardware acceleration for visitors.

Latest local production audit: homepage Performance 95 mobile / 100 desktop, Accessibility 96, Best Practices 100, SEO 100. Across ten representative page types, mobile results were 95-100 (median of three runs for the product and article pages), with desktop 98-100. The 360-degree page measured 97 mobile / 100 desktop. Individual runs, graphics modes and report paths are recorded in `artifacts/performance/summary.json`; scores vary with host load, hosting and device conditions. The homepage transferred about 0.9 MB instead of about 40 MB in the original baseline. The production build and 98 tests passed.

## Verification

`npm run build` validates production compilation and types. After building, `npm test` runs the admin integration suite, rich editor commands, search and SEO validation, image compression, and panorama camera/worker tests. `npm run test:admin` runs only the isolated integration suite against a temporary MongoDB and production Next server; it does not use your configured database or admin account. The editor tests exercise formatting, links, lists, tables, images, and undo/redo in a DOM test environment. These tests use Node 24 on this workstation. The first integration run downloads a MongoDB test binary.
