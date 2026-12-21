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
  page.setDefaultTimeout(20000);
  const product = {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    name: "Creator's <b>GPU</b>",
    stock_quantity: 2,
    price: 1000,
    image_url: "/image/cat-1.png",
  };
  const user = {
    id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
    email: "admin@example.test",
  };
  let categories = [],
    quantity = 0,
    checkout,
    inventory = [product];
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.hostname === "127.0.0.1") return route.continue();
    if (url.hostname !== "fixture.supabase.co") return route.abort();
    const table = url.pathname.split("/").pop();
    let json = [];
    if (table === "search_catalog")
      json = {
        items: inventory,
        total: inventory.length,
        brands: [],
        categories,
      };
    if (table === "products")
      json = url.searchParams.get("id")?.startsWith("eq.")
        ? product
        : inventory;
    if (table === "products" && req.method() === "POST")
      inventory.push({ ...req.postDataJSON()[0], id: "abc" });
    if (table === "products" && req.method() === "DELETE") {
      const target = url.searchParams.get("id");
      json = inventory
        .filter((x) => target === "eq." + x.id)
        .map(({ id }) => ({ id }));
      inventory = inventory.filter((x) => target !== "eq." + x.id);
    }
    if (table === "cart_items") {
      if (req.method() === "POST") {
        const rows = req.postDataJSON();
        quantity = (rows[0] || rows).quantity;
      }
      if (req.method() === "DELETE") quantity = 0;
      json = quantity ? [{ quantity, products: product }] : [];
    }
    if (table === "place_order") {
      checkout = req.postDataJSON();
      json = user.id;
      quantity = 0;
    }

    if (table === "user") json = user;
    if (table === "user_profiles") json = { ...user, is_admin: true };
    if (table === "categories") {
      if (req.method() === "POST")
        categories = [{ ...req.postDataJSON(), id: "abc" }];
      if (req.method() === "PATCH")
        categories = [{ ...req.postDataJSON(), id: "abc" }];
      json = req.method() === "GET" ? categories : categories[0];
      if (req.method() === "DELETE") categories = [];
    }
    await route.fulfill({ json });
  });
  const go = (path) => page.goto(server.resolvedUrls.local[0] + path);
  await go("products.html");
  await page.locator(".product-card .buy button").click();
  await page.waitForFunction(() => localStorage.cart?.includes("quantity"));
  assert.equal(
    await page.locator(".product-card h3").textContent(),
    product.name,
  );
  await go("cart.html");
  await page.getByText("+", { exact: true }).click();
  await page
    .locator("#summary-items")
    .getByText("2", { exact: true })
    .waitFor();
  assert.match(await page.locator("#summary-total").innerText(), /2,000/);
  assert.ok(
    await page
      .locator(".cart-item .btn-danger")
      .evaluate((e) => e.getBoundingClientRect().right <= innerWidth),
  );
  await page.getByText("+", { exact: true }).click();
  await page.getByText("Only 2 in stock").waitFor();
  await page.locator("#checkout-btn").click();
  await page.locator("#login-dropdown.active").waitFor();
  await page.reload();
  await page.locator(".cart-item .btn-danger").click();
  await page
    .locator("#cart-summary-container.hidden")
    .waitFor({ state: "attached" });
  console.log("Mobile guest cart passed");
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.evaluate(
    (user) =>
      localStorage.setItem(
        "sb-fixture-auth-token",
        JSON.stringify({
          access_token: "fixture",
          refresh_token: "fixture",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user,
        }),
      ),
    user,
  );
  await page.evaluate(
    (id) => (localStorage.cart = JSON.stringify([{ id, quantity: 1 }])),
    product.id,
  );
  await go("cart.html");
  await page.locator(".cart-item").waitFor();
  assert.equal(quantity, 1);
  assert.equal(await page.evaluate(() => localStorage.cart), undefined);
  await page.getByText("+", { exact: true }).click();
  await page
    .locator("#summary-items")
    .getByText("2", { exact: true })
    .waitFor();
  assert.equal(quantity, 2);
  await page.click("#checkout-btn");
  await page.fill("#recipient", "Test Buyer");
  await page.fill("#phone", "0771234567");
  await page.fill("#destination", "14 Test Street, Colombo");
  await page.click("#continue");
  await page.click("#place");
  await page.locator("#receipt").waitFor();
  assert.deepEqual(checkout.expected, { [product.id]: [2, 1000] });
  assert.equal(checkout.recipient, "Test Buyer");
  console.log("Signed-in cart, delivery, review and receipt passed");
  await go("admin-categories.html");
  await page.getByLabel("Name", { exact: true }).fill("Storage");
  await page.getByText("Add category").click();
  await page.getByText("Edit", { exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("SSD");
  await page.getByText("Save changes").click();
  await page.getByText("SSD", { exact: true }).waitFor();
  await page.getByText("Delete", { exact: true }).click();
  await page.click("dialog .accept");
  await page.getByText("Category deleted.").waitFor();
  assert.equal(categories.length, 0);
  categories = [{ id: "123", name: "Storage" }];
  await go("admin-products.html");
  await page.getByText("Add New Product").click();
  await page.fill("#prod-name", "New drive");
  await page.fill("#prod-brand", "Example");
  await page.selectOption("#part-type", "ssd");
  await page.fill("#spec-drive", "NVMe");
  await page.fill("#prod-price", "1500");
  await page.fill("#prod-stock", "3");
  await page.selectOption("#prod-category", "123");
  await page.click("#prod-submit");
  const driveRow = page.locator("#records tr").filter({
    has: page.getByRole("link", {
      name: "New drive",
      exact: true,
      includeHidden: true,
    }),
  });
  await driveRow.waitFor();
  assert.equal(inventory[1].brand, "Example");
  assert.equal(inventory[1].builder_slot, "ssd");
  assert.deepEqual(inventory[1].builder_specs, { drive: "NVMe" });
  await driveRow.getByRole("button", { name: "Delete", exact: true }).click();
  const confirmation = page
    .getByRole("dialog")
    .filter({ hasText: "Delete New drive" });
  await confirmation
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await page.getByText("Product deleted.", { exact: true }).waitFor();
  await driveRow.waitFor({ state: "detached" });
  assert.deepEqual(
    inventory.map((item) => item.id),
    [product.id],
  );
  await page
    .locator("#records tr")
    .filter({
      has: page.getByRole("link", { name: product.name, exact: true }),
    })
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  await page.waitForFunction(() =>
    document.querySelector("#prod-name")?.value.includes("GPU"),
  );
  assert.deepEqual(errors, []);
  console.log("Desktop category management and product editor passed");
} finally {
  await browser.close();
  await server.close();
}
