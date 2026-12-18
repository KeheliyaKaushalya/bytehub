import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
process.env.VITE_SUPABASE_URL = "https://fixture.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "test-only";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5183 },
  envDir: false,
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 840 } });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.error(e.message);
  });
  const { PGlite } = await import("@electric-sql/pglite");
  const { readFileSync: read } = await import("node:fs");
  const db = new PGlite();
  await db.exec(
    "create table categories(id uuid primary key,name text unique,image_url text);create table products(id uuid primary key,category_id uuid references categories,name text,description text, price int, stock_quantity int,featured boolean,image_url text);",
  );
  await db.exec(read("supabase/catalog.sql", "utf8"));
  const cats = (await db.query("select * from categories order by name")).rows;
  const rows = (
    await db.query(
      "select p.*,json_build_object('name',c.name) categories from products p join categories c on p.category_id=c.id",
    )
  ).rows;
  await db.close();
  page.setDefaultTimeout(15000);
  await page.route("https://fixture.supabase.co/**", (route) => {
    const url = new URL(route.request().url()),
      q = url.searchParams;
    let json = url.pathname.endsWith("categories") ? cats : rows;
    if (q.has("featured")) json = rows.filter((r) => r.featured);
    if (q.get("id")?.startsWith("in."))
      json = rows.filter((r) => q.get("id").includes(r.id));
    if (q.get("id")?.startsWith("eq."))
      json = rows.find((r) => r.id === q.get("id").slice(3));
    if (q.has("name"))
      json = rows.filter((r) =>
        r.name
          .toLowerCase()
          .includes(q.get("name").split("%")[1].toLowerCase()),
      );
    return route.fulfill({ json });
  });
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(server.resolvedUrls.local[0]);
    await page.locator(".product-card").first().waitFor();
    await page.locator(".shelf a").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator(".hardware").count(), 20);
    if (process.env.SHOTS)
      await page.screenshot({
        path: "../home" + width + ".png",
        fullPage: true,
      });
    await page.locator(".shelf a").first().click();
    await page.locator(".product-card").first().waitFor();
    assert.equal(await page.locator(".product-card").count(), 3);
    await page.selectOption("#filter", "");
    await page.check("#available");
    await page.selectOption("#sort", "low");
    assert.equal(await page.locator(".product-card").count(), 34);
    await page.locator(".product-card a").first().click();
    await page.locator(".product-detail-image .hardware").waitFor();
    if (process.env.SHOTS)
      await page.screenshot({
        path: "../detail" + width + ".png",
        fullPage: true,
      });
    await page.fill("#quantity", "2");
    await page.click("#add-to-cart-btn");
    await page.waitForFunction(
      () => document.querySelector("#count").textContent === "2",
    );
    await page.click("#bag");
    await page.locator(".cart-item").waitFor();
    if (process.env.SHOTS)
      await page.screenshot({
        path: "../cart" + width + ".png",
        fullPage: true,
      });
    await page.click(".cart-item .btn-danger");
    await page.locator(".empty-state").waitFor();
    await page.fill("#search-box", "Ryzen");
    await page.press("#search-box", "Enter");
    await page.locator(".product-card").first().waitFor();
    assert.equal(await page.locator(".product-card").count(), 2);
    console.log(width, "passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
