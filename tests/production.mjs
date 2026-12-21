import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
const server = await preview({
  preview: { host: "127.0.0.1", port: 5222, strictPort: true },
});
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  const base = server.resolvedUrls.local[0];
  const product = {
    id: "aaa00000-0000-4000-8000-000000000001",
    name: "Desktop kit",
    description: "Quiet & cool",
    image_url: "/byte.svg",
    brand: "Fixture",
    price: 95000,
    stock_quantity: 2,
  };
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const paths = [],
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => paths.push(new URL(r.url()).pathname));
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(base).origin) return route.continue();
      if (url.pathname.endsWith("/products")) {
        if (!url.searchParams.has("id"))
          assert.doesNotMatch(url.searchParams.get("select"), /\*|gallery/);
        return route.fulfill({
          json: url.searchParams.has("id") ? product : [product],
        });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto(base);
    await page.locator(".product-card").first().waitFor();
    assert.ok(
      paths.includes(
        width === 390 ? "/image/tower-small.webp" : "/image/tower.webp",
      ),
    );
    assert.ok(
      !paths.includes(
        width === 390 ? "/image/tower.webp" : "/image/tower-small.webp",
      ),
    );
    assert.ok(!paths.some((u) => /\/(checkout|reviews)-.*\.js$/.test(u)));
    await page.goto(
      base + "product-detail.html?id=" + product.id + "&source=test",
    );
    const ld = page.locator('script[type="application/ld+json"]');
    const data = JSON.parse(await ld.textContent({ timeout: 10000 }));
    assert.equal(data.name, product.name);
    assert.equal(data.offers.priceCurrency, "LKR");
    assert.equal(data.offers.price, "95000.00");
    assert.equal(data.offers.availability, "https://schema.org/InStock");
    assert.equal(
      await page.locator('link[rel="canonical"]').getAttribute("href"),
      base + "product-detail.html?id=" + product.id,
    );
    assert.equal(
      await page.locator("#focus-image img").getAttribute("loading"),
      "eager",
    );
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width + "px homepage assets and product metadata passed");
  }
} finally {
  await browser?.close();
  await server.close();
}
