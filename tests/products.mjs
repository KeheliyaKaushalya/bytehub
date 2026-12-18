import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { setup } from "./catalog-db.mjs";
import { readFileSync } from "node:fs";
process.env.VITE_SUPABASE_URL = "https://fixture.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "test-only";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5198, strictPort: true },
  envDir: false,
});
await server.listen();
const db = await setup();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  await db.exec(readFileSync("supabase/migrations/005_builder.sql", "utf8"));
  const rows = (
    await db.query(
      "select p.*,json_build_object('name',c.name) categories from products p join categories c on p.category_id=c.id order by p.name",
    )
  ).rows;
  const cats = (await db.query("select * from categories order by name")).rows;
  const drive = rows.find((p) => p.name === "WD Black SN770 1TB");
  Object.assign(drive, {
    variant_group: "WD Black SN770",
    variant_label: "1 TB",
    sku: "SN770-1T",
    specifications: {
      Capacity: "1 TB",
      Interface: "PCIe 4.0",
      Format: "M.2 2280",
    },
    product_version: 1,
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(18000);
  const user = {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    email: "staff@example.test",
  };
  await page.addInitScript(
    (user) =>
      localStorage.setItem(
        "sb-fixture-auth-token",
        JSON.stringify({
          user,
          access_token: "test-session",
          refresh_token: "refresh",
          expires_at: Date.now() / 1000 + 3600,
        }),
      ),
    user,
  );
  let uploaded = 0,
    cart,
    stale = false;
  await page.route("https://fixture.supabase.co/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      q = url.searchParams,
      table = url.pathname.split("/").pop();
    let json = [];
    if (url.pathname.startsWith("/storage/")) {
      if (req.method() === "POST") {
        uploaded++;
        return route.fulfill({ json: { Key: "bytehub-catalog/" + table } });
      }
      return route.fulfill({ path: "public/image/tower.png" });
    }
    if (table === "user_profiles") json = { is_admin: true };
    if (table === "user") json = user;
    if (table === "categories") json = cats;
    if (table === "cart_items" && req.method() === "POST")
      cart = req.postDataJSON();
    if (table === "products") {
      if (req.method() === "POST") {
        rows.unshift({
          ...req.postDataJSON()[0],
          categories: drive.categories,
          id: "aaaa1111-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
          product_version: 1,
        });
      } else if (req.method() === "PATCH") {
        json = stale ? [] : [{ id: drive.id }];
      } else if (q.get("id"))
        json = rows.find((r) => r.id === q.get("id").slice(3));
      else if (q.get("variant_group"))
        json = rows.filter(
          (r) => r.variant_group === q.get("variant_group").slice(3),
        );
      else json = rows;
    }
    await route.fulfill({ json });
  });
  const shot = async (title) => {
    if (process.env.SHOTS) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: "../ByteHub-" + title + ".png",
        fullPage: true,
      });
    }
  };
  const base = "http://127.0.0.1:5198/";
  await page.goto(base + "admin-products.html");
  await page.waitForSelector("#records tr");
  await shot("Products");
  await page.fill("#search", "SN770");
  await page.getByText("Add variant", { exact: true }).click();
  await page.fill("#prod-name", "WD Black SN770 2TB");
  await page.fill("#sku", "SN770-2T");
  await page.fill("#option", "2 TB");
  await page.fill("#prod-price", "41900");
  await page.fill("#prod-stock", "6");
  await page.locator("#specs input").nth(1).fill("2 TB");
  await page.selectOption("#part-type", "ssd");
  await page.fill("#spec-drive", "NVMe");
  await page.evaluate(() => scrollTo(0, 0));
  await shot("Edit");
  await page.setInputFiles("#files", {
    name: "wrong.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await page.getByText(/Use JPG/).waitFor();
  await page.setInputFiles("#files", "public/image/tower.png");
  await page.getByText("Set cover").click();
  await page.getByText("Set cover").click();
  await page.click("#prod-submit");
  await page.getByText("Product saved.").waitFor();
  assert.equal(uploaded, 1);
  assert.equal(rows[0].gallery.length, 1);
  assert.equal(rows[0].specifications.Capacity, "2 TB");
  await page.getByText("Edit", { exact: true }).first().click();
  stale = true;
  await page.click("#prod-submit");
  await page.getByText(/listing changed/).waitFor();
  await page.click("#cancel");
  await page.goto(base + "product-detail.html?id=" + drive.id);
  await page.locator("#options-panel a").filter({ hasText: "2 TB" }).click();
  await page.getByText("WD Black SN770 2TB", { exact: true }).waitFor();
  await page.locator("#options-panel a").first().waitFor();
  assert(
    await page
      .locator("#focus-image .hardware")
      .evaluate((e) => e.clientWidth > 200 && e.clientHeight > 120),
  );
  await shot("Variant");
  await page.getByLabel("View image 2").click();
  await page.waitForFunction(
    () => document.querySelector("#focus-image img")?.naturalWidth > 0,
  );
  await page.getByLabel("View image 1").click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert(
    await page
      .locator("#focus-image .hardware")
      .evaluate((e) => e.clientWidth > 180 && e.clientHeight > 120),
  );
  await shot("Product-Mobile");
  await page.click("#add-to-cart-btn");
  await page.waitForFunction(
    () => document.querySelector("#count").textContent === "1",
  );
  assert.equal(cart.product_id, rows[0].id);
  await page.goto(base + "admin-products.html");
  await page.waitForSelector("#records tr");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByText("Edit", { exact: true }).first().click();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Passed product editor, image validation, upload, cover selection, stale update, variant purchase selection and mobile layouts",
  );
} finally {
  await browser.close();
  await db.close();
  await server.close();
}
