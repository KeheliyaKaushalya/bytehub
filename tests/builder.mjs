import { chromium } from "playwright";
import { createServer } from "vite";
import { setup } from "./catalog-db.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
process.env.VITE_SUPABASE_URL = "https://fixture.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "test-only";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5196, strictPort: true },
  envDir: false,
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const db = await setup();
try {
  for (const f of ["004_checkout", "005_builder"])
    await db.exec(readFileSync("supabase/migrations/" + f + ".sql", "utf8"));
  const rows = (
    await db.query("select * from products where builder_slot is not null")
  ).rows;
  const page = await browser.newPage({
    viewport: { width: 1440, height: 980 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(9000);
  await page.route("https://fixture.supabase.co/**", (route) => {
    const url = new URL(route.request().url());
    const json = url.pathname.endsWith("/products")
      ? rows.filter(
          (r) =>
            !url.searchParams.has("id") ||
            url.searchParams.get("id").includes(r.id),
        )
      : [];
    return route.fulfill({
      json,
      headers: {
        "content-range": "0-23/24",
        "access-control-expose-headers": "Content-Range",
      },
    });
  });
  await page.goto("http://127.0.0.1:5196/builder.html");
  const pick = async (name) =>
    page.getByRole("button", { name: new RegExp("^Select " + name) }).click();
  const shot = async (name) => {
    if (process.env.SHOTS) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: "../ByteHub-" + name + ".png",
        fullPage: true,
      });
    }
  };
  await pick("AMD Ryzen 5 7600");
  assert(
    await page.getByRole("button", { name: /^Select MSI B550/ }).isDisabled(),
  );
  await shot("Builder");
  await page.check("#filter");
  assert.equal(await page.locator("#options article").count(), 1);
  await pick("Gigabyte");
  await page.reload();
  await page.locator("#options article").first().waitFor();
  assert.equal(await page.innerText("#progress"), "2 / 7 core parts");
  await page.setViewportSize({ width: 390, height: 844 });
  await pick("Corsair Vengeance");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await shot("Builder-Mobile");
  for (const n of ["Sapphire", "Kingston NV2", "Corsair CX", "Corsair 4000"])
    await pick(n);
  assert.equal(await page.innerText("#progress"), "7 / 7 core parts");
  await page.setViewportSize({ width: 1440, height: 980 });
  await shot("Builder-Summary");
  await page.click("#transfer");
  await page.waitForURL("**/cart.html");
  await page.waitForSelector(".cart-item");
  assert.equal(await page.locator(".cart-item").count(), 7);
  assert.deepEqual(errors, []);
  console.log(
    "Passed builder navigation, compatibility filter, saved selection, mobile layout and cart",
  );
} finally {
  await browser.close();
  await server.close();
  await db.close();
}
