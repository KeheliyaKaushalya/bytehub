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
let db;
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 840 } });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.error(e.message);
  });
  const { setup, search } = await import("./catalog-db.mjs");
  db = await setup();
  await db.exec("set role anon");
  const cats = (await db.query("select * from categories order by name")).rows;
  const rows = (
    await db.query(
      "select p.*,json_build_object('name',c.name) categories from products p join categories c on p.category_id=c.id",
    )
  ).rows;

  page.setDefaultTimeout(15000);
  await page.route("https://fixture.supabase.co/**", async (route) => {
    const url = new URL(route.request().url()),
      q = url.searchParams;
    if (url.pathname.endsWith("/search_catalog"))
      return route.fulfill({
        json: await search(db, route.request().postDataJSON()),
      });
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
    const waitForCount = (n) =>
      page.waitForFunction(
        (n) =>
          document
            .querySelector("#matches")
            ?.textContent.includes("of " + n + " products"),
        n,
      );
    await page.click("#chips button");
    await waitForCount(36);
    if (process.env.SHOTS)
      await page.screenshot({ path: "../ByteHub-Catalog-" + width + ".png" });
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector("#matches").textContent.includes("13–24"),
    );
    await page.goBack();
    await page.waitForFunction(() =>
      document.querySelector("#matches").textContent.includes("1–12"),
    );
    if (width < 801) await page.click("#toggle-filters");
    await page.fill("#brand-search", "AMD");
    await page.getByLabel("AMD", { exact: true }).check();
    await waitForCount(2);
    await page.fill("#max", "40000");
    await page.click("#refine .apply");
    await waitForCount(1);
    await page.fill("#min", "45000");
    await page.click("#refine .apply");
    assert.equal(
      await page.locator("#max").evaluate((n) => n.validity.valid),
      false,
    );
    await page.fill("#min", "1");
    await page.fill("#max", "100");
    await page.click("#refine .apply");
    await page.locator(".blank").waitFor();
    await page.click("#clear");
    await waitForCount(36);
    if (width === 390 && process.env.SHOTS)
      await page.screenshot({ path: "../ByteHub-Filters.png" });

    await page.check("#available");
    await page.selectOption("#sort", "low");
    await waitForCount(34);
    await page.waitForFunction(
      () =>
        document.querySelector(".product-card h3").textContent ===
        "Logitech K120",
    );
    assert.equal(await page.locator(".product-card").count(), 12);
    if (width < 801) await page.click("#finish");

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
    await page.fill("#search-box", "RTX");
    await page.locator("#suggestions a").first().waitFor();
    await page.press("#search-box", "ArrowDown");
    await page.press("#search-box", "Enter");
    await page.waitForURL("**/product-detail.html?id=*");
    await page.waitForFunction(() =>
      document.querySelector("#product-name")?.textContent.includes("RTX"),
    );
    console.log(width, "passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await db?.close();
  await browser.close();
  await server.close();
}
