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

## Verification

`npm run build` validates production compilation and types. `npm run test:admin` runs an isolated integration suite against a temporary MongoDB and production Next server; it does not use your configured database or admin account. The first test run downloads a MongoDB test binary.
