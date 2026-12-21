# ByteHub | Phase 12

ByteHub is a PC hardware storefront with a responsive Vite frontend, React and TypeScript account pages, and Supabase Auth and PostgreSQL. The storefront includes a category shelf, featured products, search, sorting and stock filters. The administration pages manage products, categories, orders, users and FAQs.

## Upgrade from Phase 11

Apply the Phase 12 patch to a clean Phase 11 checkout. Keep the existing database through migration 009 and the same public Supabase settings. No new packages or SQL are required.

### Storefront performance

The homepage and About page preload one WebP hero per viewport. The mobile file is 48,044 bytes and the desktop file is 173,500 bytes. The component illustration is 173,558 bytes. Original PNGs remain available for existing URLs and the upload tests. Product images outside the main gallery view load lazily. Checkout and review modules load on demand. Featured products and cart items request only the database columns needed for display.

### Search and sharing

Set SITE_URL in .env to the actual public HTTPS storefront origin without a subpath when you have a domain. Leave it unset during local development. Build output always includes robots.txt. With SITE_URL configured, the build also emits sitemap.xml, canonical links for public pages and absolute social image URLs. Set SITEMAP_PRODUCTS=true to include product IDs in the sitemap. This optional step reads public IDs in batches using the configured browser key. Rebuild when products are added or removed. A failed query stops that build.

Product pages add canonical links and Product JSON-LD with LKR prices and stock after loading the selected item. Share crawlers that do not run JavaScript see the generic product preview. Admin, account and transaction pages request no indexing. Database permissions remain responsible for access control.

### Build and delivery

Use Node 24. Run the following commands from the repository root.

```powershell
npm ci
npm test
npm run build
node tests/build.mjs
npx playwright install chromium
node tests/production.mjs
```

The production browser test intercepts external requests with fixtures. The build checks the page metadata, sitemap when enabled, image sizes and an 85 KB gzip limit on initial homepage scripts.

GitHub Actions runs on pull requests, pushes to main and manual dispatch. The verification job uses fixture settings. It runs the build, database tests and ten browser suites. Dependabot checks npm and GitHub Actions weekly.

To enable delivery, add SITE_URL, NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as repository variables under Settings → Secrets and variables → Actions → Variables. Only use public values. Optionally add SITEMAP_PRODUCTS with the value true. A successful main run with all three required variables creates a release artifact from dist for seven days. Without them the packaging job is skipped. The workflow does not publish to a host. Deploy the artifact at the domain root and check the response headers below.

## Previous upgrade from Phase 10 to Phase 11

Apply the patch on a clean Phase 10 checkout. Run the complete `supabase/migrations/009_hardening.sql` file once in the same Supabase project after 008. Test on staging before deployment. No additional packages are required.

The app remains a Vite project. Keep a complete pair of settings in .env. The VITE pair takes precedence. Configuration checks run before startup and build. They check key format and the declared legacy role. Supabase still authenticates requests and enforces database policies.

- VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
- NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

Use a project HTTPS origin without a path. HTTP is supported only on loopback for development. Use a publishable key or legacy anon key. Keep server secrets out of the frontend. Restart Vite after changes.

### Access and validation checks

- Role changes through set_admin lock the two profiles, recheck the caller and record the change in admin_role_events in one transaction. Admins can read the event log. Client roles cannot edit it. Direct SQL changes by the database owner and historical changes are outside this log.
- Support messages require a 2–100 character name, an email up to 254 characters, an optional subject up to 160 characters and a 10–4000 character message. Previous submissions remain unchanged. These limits do not rate-limit submissions.
- Cart buttons use event listeners and render product data as text. The browser policy permits same-origin scripts and restricts API requests to the configured project and the site itself in production.
- Run npm test, then node tests/interface.mjs and npm run test:browser with Chromium installed. Verify sign-in, recovery, uploads, support submission and role changes on staging with separate test accounts.

### Deployment checks

The build writes dist/_headers for compatible static hosts. On other hosts, configure the equivalent HTTP response headers. Check the deployed HTML response in browser developer tools. Verify Content-Security-Policy, Referrer-Policy, X-Content-Type-Options, X-Frame-Options and Permissions-Policy. The current styles require inline CSS. Rebuild for each deployment environment.

This focused review covers the configuration, role-change workflow, support form and storefront rendering. Live database grants, hosting, rate limits and dependency advisories require separate verification.

## Previous upgrade from Phase 9 to Phase 10

Apply the Phase 10 patch to a clean Phase 9 checkout. Keep the existing environment and migrations through 008. This release adds no packages or SQL.

The storefront shares navigation, keyboard focus styles and a mobile menu. Press Escape to dismiss the menu or cancel a dialog. The About page links directly to PC Builder and comparison. Help supports FAQ search. Verify the sample phone numbers, addresses and opening hours in contact.html before publishing.

Orders, users, categories and FAQs use the dashboard navigation. Search for an order or account, filter by status or role and review the confirmation before making changes. Run `node tests/interface.mjs` with Playwright Chromium to test the responsive layouts and admin actions with simulated responses.

## Previous upgrade from Phase 8 to Phase 9

Apply the Phase 9 patch and run the entire `supabase/migrations/008_shopping.sql` file once after migrations 001–007. Use the same Supabase project. The new tables start empty. No new keys or packages are needed.

### Saved products

Open Saved in the storefront navigation. Save a specific variant from the home page, catalog or product page. Guest saves stay in this browser. After sign-in, choose Import guest wishlist in Saved to add those products to your account. On shared computers, check whose guest items are in the browser before importing. Signed-in wishlists sync through Supabase and are private to the owner. Saving does not reserve stock.

Compare up to four products. Scroll the comparison horizontally on narrow screens to see prices, availability, ratings and specifications. A dash means a field has no listed value. Recently viewed keeps the last 12 distinct product pages. Comparisons and history use browser storage, separated by guest or signed-in account. They remain on this device across sign-outs. Clear them in their respective tabs on shared computers.

### Reviews and ratings

Buyers can publish a 1–5 rating and optional review of up to 1,200 characters after a delivered order containing that exact product ID. Editing replaces their previous rating. Reviews are public and show a verified buyer label without names or order references. Avoid personal details in the text. Buyers can remove their own reviews. Admins can remove other reviews from the product page. Removing a product deletes its wishlist entries and reviews.

### Staging check

Use a guest browser to save and compare two products. Check the guest import with a test account, then use another account to check isolation. After a test delivery, publish a rating and confirm the public average changes after reload. Verify the other account cannot rate the item before purchasing it. Remove the review. Local browser tests simulate the API with an isolated database and do not modify hosted data.

## Previous upgrade from Phase 7 to Phase 8

Run `supabase/migrations/007_products.sql` once in the existing Supabase SQL Editor after migrations 001–006. It requires Supabase Storage. The transaction adds product fields, uniqueness checks, a revision counter and a public bucket named `bytehub-catalog`. A name collision stops the transaction. Check the existing bucket before proceeding. Do not change a private bucket to public. Deploy the new editor and storefront together after migration.

### Manage products

Open Admin > Products. Search by product name, SKU, brand or variant and filter by category, featured status or availability. Select a name to preview the listing. Use Edit to change a product. Updates and deletion check the saved product revision. If stock or listing details have changed, refresh and review the current version. Inventory thresholds and history remain under Inventory.

- Use a distinct SKU for each sellable product. SKUs are optional and case-insensitively unique.
- To link options, edit the first product, enter a variant group and option label, and save. Select Add variant on its row. Enter a distinct product name including the option, price, stock and SKU. Verify the copied images, specifications and PC Builder fields. Stock starts at zero for the new item. Use the same case-sensitive group and category across options. Clear both group and label to detach an item.
- Each option is an independent product with its own catalog entry. Switching options opens the corresponding product page. Orders retain the product name at checkout. Existing orders and stock are preserved.
- Custom specification rows appear on the product page. The PC Builder uses its own structured fields. Keep these consistent and avoid duplicating the builder fields in custom specifications.
- Add up to six images using local JPEG, PNG or WebP files up to 5 MB each or public HTTPS links. Select Set cover to promote a photo. Only upload public product photos. Saving uploads files before the database write. A failed save may leave an unlinked object. Removing a photo or product does not delete the stored file because other variants may reference it. Review references before manually removing unused objects.

### Staging check

Use a test administrator to upload two small images, change the cover and save. Open a private browser window to verify both images display without login. Confirm ordinary users cannot upload. Create another option, switch between options on the storefront, and verify the cart shows the selected name, quantity and price. Local tests simulate Storage HTTP responses and database tables. They do not exercise the hosted Storage service.

## Previous upgrade from Phase 6 to Phase 7

Apply the Phase 7 patch to your existing project. Run the entire file `supabase/migrations/006_admin.sql` once after migrations 001–005 in the same Supabase project. The migration adds a reorder point to each product and starts logging quantity and threshold changes. It leaves current stock and orders unchanged. No additional environment variables or dependencies are needed.

### Store operations

Sign in as an administrator and open `/admin.html`. Choose 7, 30 or 90 calendar days including today in Asia/Colombo. The selector controls the delivered total, average, daily chart and top products. Open Daily values for exact amounts. Delivered sales use the most recent status timestamp and fall back to the creation timestamp for older records. Top products use the item prices and quantities recorded at purchase. Delivery alone does not confirm cash collection. Pending orders, inventory and account counts reflect the current store regardless of the selected sales period.

Open Inventory or select a stock alert. Search by product or category and filter stock levels. Each product starts with a reorder point of five. Positive quantities at or below that point are low. Zero is always out of stock. A point of zero disables the low-stock warning for positive quantities. Alerts update when you load or refresh the page and after edits. No external notifications are sent.

Select a product to enter the new total quantity and reorder point. The dialog shows the five latest changes since installation, including checkout and cancellation adjustments. If another action changes the count while you edit, close the dialog and refresh before trying again. Administrators can read the history but cannot write it directly via the client. Product specifications, pricing and category edits remain in Products.

### Verify in staging

Check an empty sales period, then use a test order to confirm that the delivered amount appears only after delivery. Set a test item to its reorder point, then to zero. Confirm it moves between the two alerts and appears in history. Restore the original count. Verify a regular customer cannot open the dashboard. The local browser test uses simulated API responses backed by a disposable PostgreSQL database.

## Previous upgrade from Phase 5 to Phase 6

Run `supabase/migrations/005_builder.sql` in the same Supabase project after migrations 001 through 004. Deploy the updated storefront and product editor together. Open `/builder.html` or choose PC Builder in the store navigation. No new packages or environment variables are needed.

### Configure components

In Admin > Products, edit a product and select its PC builder component type. Products are excluded by default. This assignment is independent of category names. The migration assigns up to 24 examples by original ID, category and name. It leaves custom products, prices and inventory alone. Review the sample specifications before using them for sales.

Use matching labels for sockets, board sizes, drive interfaces and memory generations. For example, enter AM5 for a processor socket and AM4, AM5 for a cooler with both mounts. Use millimetres for GPU length and case clearance. Enter the GPU manufacturer's recommended system power supply rating in watts, not the GPU's power draw. Leave uncertain fields empty. When changing the model on an existing listing, review all its specifications.

### Build and purchase

The progress indicator tracks seven core parts for a desktop with a dedicated graphics card. A separate cooler is optional in the picker. Confirm a cooler is provided before assembly. Select a part to advance, choose its row to change it or remove it with the cross. On narrow screens swipe across the component list. The selection persists in local browser storage across visits and sign-ins on this device. Start over clears the selection without changing the cart.

The builder compares available specifications. Known conflicts prevent selection. Missing values generate reminders and allow purchase. These checks cannot guarantee full compatibility. Verify CPU support lists, BIOS versions, power requirements, connector counts, mounting kits, RAM clearance, storage slots and cooling before ordering.

Customers may add partial selections. Each addition increases the cart by one of each selected item. Signed-in carts use a single database transaction. Guest carts use local storage. Adding to the cart does not reserve stock. Checkout revalidates stock and prices. The cart contains separate products and does not enforce builder rules after editing.

## Previous upgrade from Phase 4 to Phase 5

Apply the Phase 5 patch to the existing repository. Run the full contents of `supabase/migrations/004_checkout.sql` once in the same project's SQL Editor after migrations 001–003. The script preserves existing orders. It makes the old checkout function internal, so deploy the updated storefront with the migration. Earlier clients cannot place orders after the change. No new credentials or packages are required.

### Shopping and fulfillment

- Guests can edit the cart and sign in at checkout. The existing merge reconciles browser items against current inventory. Stock is reserved only when the order is placed.
- Customers review the recipient, Sri Lankan phone number, delivery address, optional instructions, quantities and total before submitting. Saved addresses can be copied and edited for a single order. The original profile and address book stay unchanged. New orders store the contact and delivery details used at checkout.
- The defaults are free delivery and cash on delivery in LKR. No online funds are collected. Confirm those business terms before launch. A delivered order does not prove cash collection.
- A transaction checks prices, quantities and stock. A repeated submission with the same customer and request ID returns the existing order. If the response is lost, check My orders before retrying. Refresh a changed cart and review the new amount.
- Customers can cancel their own pending orders. Staff can cancel pending or processing orders. Cancellation restores inventory once for products that still exist. Fulfillment proceeds from pending to processing, shipped and delivered. Staff can enter an optional carrier reference when shipping. No courier integration or refund processing is included.
- Order history displays the recorded information for new orders. Older records may lack recipient details. Existing admin tools continue to use profile information as a fallback for older name and phone fields.

### Check the update

Run the local checks below, including `node tests/checkout.mjs`. In staging, use two test accounts. Place a small order with one account and verify stock, the order receipt and delivery details. Check that the other customer cannot access it. Cancel the pending order, then verify inventory. Place a second test order, advance it from the admin page and confirm customer cancellation disappears after processing.


## Previous upgrade from Phase 3 to Phase 4

With the Phase 4 patch applied, run `supabase/migrations/003_catalog.sql` in the existing project SQL Editor. Use the full file in one query. Keep your existing .env and catalog. No dependency changes are required. Restart Vite and open /products.html.

The migration adds an optional brand, fills it for unchanged original sample names and IDs, and creates the search_catalog function. Existing non-null brands are preserved. Use Admin panel > Products > Edit to set the brand on other products. If you import the demo catalog later, rerun migration 003 to fill missing sample brands.

Search uses literal, case-insensitive words across model names, brands, descriptions and categories. Every word must match. The header shows up to five suggestions after two characters. Use the arrow keys and Enter to open a product or Escape to dismiss. A new header search starts with fresh filters.

Select any number of categories or brands. Options within one group are alternatives. Different groups apply together. Minimum and maximum prices are inclusive. The URL records active filters, search, sort and page. Each page contains up to 12 products. Results are read under the caller's row-level policies. The implementation scans matching catalog text and counts exact results. Benchmark larger inventories before deploying at scale.

## Earlier upgrade from Phase 2 to Phase 3

Keep the existing Git repository, dependencies and local .env. This update contains only changed files. Review local changes before applying it. No existing tables, products, accounts or orders need to be deleted.

1. In the existing Supabase SQL Editor, run the full contents of `supabase/migrations/002_accounts.sql` once. It requires migration 001. The transaction creates a private address book and a new order address field. Earlier orders have no snapshot. Do not rerun 001 or the catalog.
2. Under Authentication > URL Configuration, allow the exact return URLs below. Use the actual Vite origin if yours differs. Retain the production Site URL for a deployed site and add the production HTTPS equivalents. For an exclusively local development project set Site URL to `http://localhost:5173`.
3. Enable the email provider and Confirm email to require registration verification. Use the standard Supabase confirmation and recovery links. Custom templates must preserve the requested redirect. Configure production email delivery before opening signups to customers.
4. Run `npm run dev -- --port 5173 --strictPort` and open `http://localhost:5173/login.html`. Stop another local Vite process first if it uses port 5173.

```text
http://localhost:5173/verify.html
http://localhost:5173/reset-password.html
```

## Customer accounts

- The Account dropdown supports quick login and links to the full sign-in, signup and recovery pages. Sign-up and password changes use a 10-character minimum in the UI. Configure the corresponding policy in Supabase Auth for server enforcement.
- The dashboard shows recent orders, delivered order value and access to profile, addresses and security. Admin navigation follows the database profile. Database permissions enforce access.
- Save a named address and choose Use for delivery. This copies it to the profile for checkout. Editing or deleting a saved entry leaves that checkout copy unchanged. Select a replacement or use Clear address. New orders require an address at checkout. Customers can use the profile copy or supply a different one.
- Order history includes filtering, item totals, status progress and the admin-entered tracking reference. Staff supply carrier references manually.
- Change password verifies the current password. Reset links use a separate in-memory session. After following the link, complete the reset in that tab without refreshing. Request a new link if the page is closed. Sign out other devices revokes their ability to refresh. Existing access tokens may be valid until expiry.

## Local checks

The project was tested with Node 24. Run these commands from the project root. Existing Phase 2 installations can reuse node_modules.

```powershell
npm ci
npm test
npx playwright install chromium
npm run test:browser
npm run test:store
node tests/accounts.mjs
node tests/checkout.mjs
node tests/builder.mjs
node tests/admin.mjs
node tests/products.mjs
node tests/shopping.mjs
node tests/interface.mjs
npm run build
```

Database tests run against an isolated PGlite instance. Playwright tests use simulated API responses and test accounts. On a staging project verify the real confirmation email and recovery links, sign in, save a delivery address, place a test order, change the profile address and verify the previous order still displays its original address.

## New installations only

**Fresh test project** — Create a separate, empty Supabase project. In its SQL Editor, run `supabase/migrations/001_foundation.sql` once, then run `supabase/migrations/002_accounts.sql` once before creating users. Configure the email redirects described above. Then run `supabase/catalog.sql` once for the optional 36-product sample catalog. Run `supabase/migrations/003_catalog.sql` after the optional seed, then run `supabase/migrations/004_checkout.sql`, `supabase/migrations/005_builder.sql`, `supabase/migrations/006_admin.sql`, `supabase/migrations/007_products.sql`, `supabase/migrations/008_shopping.sql` and `supabase/migrations/009_hardening.sql` in order. The foundation migration creates the account trigger. It does not backfill existing accounts.

## Run against the fresh project

```powershell
Copy-Item .env.example .env
notepad .env
```

Set VITE_SUPABASE_URL to the test project's URL and VITE_SUPABASE_ANON_KEY to its publishable key or legacy anon key. Vite exposes these values to visitors. Never use a secret key, service role key or database password. Save and close the file.

```powershell
npm run dev
```

Open the local URL printed by Vite. Register a test account and confirm the email if requested. Configure the Auth site URL for the local Vite origin when using confirmation emails. To make the first administrator, copy your own test account UUID from Authentication > Users and replace the placeholder in this statement in the test project's SQL Editor.

```sql
update public.user_profiles
set is_admin = true
where id = 'YOUR-TEST-USER-UUID'
returning id, is_admin;
```

Check that exactly one row changed. Sign in again, open the account menu and choose **Admin panel**. Additional roles can be assigned under Users. There is no default admin password.

## Manual acceptance checks

1. Create a category in Admin panel > Categories. Add a product in Products, select that category and mark it featured. Check the homepage and catalog.
2. Rename the category. Try deleting it with an assigned product. Move the product to another category first, then delete the empty category.
3. As a guest, add an item, change its quantity and sign in. Verify the merged cart. Review the exact quantities and prices before placing a test order.
4. Check My Orders, the remaining stock and the empty cart. Cancel the test order from Admin panel > Orders and verify stock returns once. Delivered and cancelled orders are final. Deleting a product removes its cart entries and keeps historical order line names and prices. A deleted product cannot be restocked.

## Build and limits

Run `npm run build` with the test environment configured and `npm run preview` to inspect the output. Host at the domain root. Rebuild after changing the environment.

Checkout creates a pending order without processing payment. Payment integration, shipment integration, newsletter delivery and production abuse controls are outstanding. Tracking references are entered by staff. Some existing marketing images and links are external or placeholders. The cart uses the latest saved quantity when two tabs edit the same line. Checkout checks the displayed quantities and prices against locked database rows. Validate with a hosted staging project before deployment.
