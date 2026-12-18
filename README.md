# ByteHub | Phase 2

The navy and violet storefront uses Vite and Supabase. It includes shared navigation, a category shelf, a featured collection, a filterable product catalog, product details and a responsive cart. The original React category editor and existing order and admin tools remain available.

## Upgrading from Phase 1

Keep both project folders side by side. Open PowerShell inside ByteHub-Phase-2, where package.json is located. Adjust the first path if your previous folder has a different name.

```powershell
Copy-Item ..\ByteHub-Phase-1\.env .env
npm ci
npm run dev
```

Open the local URL printed by Vite. Your existing Supabase database already contains the catalog. No SQL changes are needed. Stop any other Vite server before using the same port. Keep the local environment file out of Git.

Product images supplied through the admin dashboard take priority. The bundled hardware illustrations are representative category images for the original seeded icons. Replace them with verified product photography before commercial use. The catalog filters and sorts the returned rows in the browser. Server pagination for larger inventory is deferred.

## Local checks

Run after npm ci. Tested with Node 24.

```powershell
npm test
npx playwright install chromium
npm run test:browser
npm run test:store
```

These checks work without a Supabase account. The database tests run the migration in PGlite with simulated Supabase user identities. The browser tests run Chromium with intercepted API requests. They do not test hosted authentication or production infrastructure.

## New installations only

**Fresh test project** — Create a separate, empty Supabase project. In its SQL Editor, run `supabase/migrations/001_foundation.sql` once before creating users. Then run `supabase/catalog.sql` once for the optional 36-product sample catalog. The migration creates eight tables and an account creation trigger. It does not backfill existing accounts.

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

Checkout creates a pending order without processing payment. Delivery address snapshots, payment integration, shipment integration, password recovery, newsletter delivery and production abuse controls are outstanding. Tracking references are local test values. Some existing marketing images and links are external or placeholders. The cart uses the latest saved quantity when two tabs edit the same line. Checkout checks the displayed quantities and prices against locked database rows. Validate with a hosted staging project before deployment.
