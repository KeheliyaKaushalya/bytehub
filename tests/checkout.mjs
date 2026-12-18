import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
process.env.VITE_SUPABASE_URL = "https://fixture.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "test-only";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5192 },
  envDir: false,
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
import { setup } from "./catalog-db.mjs";
import { readFileSync } from "node:fs";
const db = await setup();
try {
  await db.exec(readFileSync("supabase/migrations/004_checkout.sql", "utf8"));
  const user = {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    email: "amal@example.test",
  };
  await db.exec(`insert into auth.users values ('${user.id}','{"full_name":"Amal Silva","phone":"0771234567"}');
 insert into cart_items select '${user.id}',id,1 from products where price in (59900,38900,54900);
 set role authenticated;set request.jwt.claim.sub='${user.id}';
 insert into saved_addresses(label,address) values ('Home','14 Lake Road, Colombo 07')`);
  const query = async (sql, args = []) => (await db.query(sql, args)).rows;
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
  });
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.addInitScript(
    (user) =>
      localStorage.setItem(
        "sb-fixture-auth-token",
        JSON.stringify({
          user,
          access_token: "test-session",
          refresh_token: "refresh",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        }),
      ),
    user,
  );
  let calls = 0;
  await page.route("https://fixture.supabase.co/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      table = url.pathname.split("/").pop();
    let json = [];
    if (table === "user") json = user;
    if (table === "user_profiles")
      json = (await query("select * from user_profiles"))[0];
    if (table === "saved_addresses")
      json = await query("select * from saved_addresses");
    if (table === "cart_items")
      json = await query(
        "select c.quantity,to_jsonb(p) products from cart_items c join products p on c.product_id=p.id order by p.name",
      );
    if (table === "orders")
      json = await query(
        "select o.*,(select json_agg(i) from order_items i where i.order_id=o.id) order_items from orders o",
      );
    if (table === "place_order") {
      calls++;
      const body = req.postDataJSON();
      try {
        json = (
          await query("select place_order($1,$2,$3,$4,$5,$6) ref", [
            JSON.stringify(body.expected),
            body.request_id,
            body.recipient,
            body.phone,
            body.destination,
            body.instructions,
          ])
        )[0].ref;
      } catch (e) {
        return route.fulfill({
          status: 400,
          json: { message: e.message, code: e.code },
        });
      }
    }
    if (table === "cancel_pending_order")
      await query("select cancel_pending_order($1)", [
        req.postDataJSON().purchase_id,
      ]);
    await route.fulfill({ json });
  });
  const shot = async (name) => {
    if (process.env.SHOTS) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: "../ByteHub-" + name + ".png",
        fullPage: true,
      });
    }
  };
  await page.goto(server.resolvedUrls.local[0] + "cart.html");
  await page.locator(".cart-item").first().waitFor();
  await shot("Cart");
  await page.click("#checkout-btn");
  await page.selectOption("#saved", { index: 1 });
  await page.fill("#phone", "000");
  await page.click("#continue");
  assert.equal(
    await page.locator("#phone").evaluate((el) => el.validity.valid),
    false,
  );
  await page.fill("#phone", "0771234567");
  await page.fill("#instructions", "Please call before arrival.");
  await shot("Delivery");
  await page.click("#continue");
  await page.click("#edit");
  assert.equal(
    await page.inputValue("#destination"),
    "14 Lake Road, Colombo 07",
  );
  await page.click("#continue");
  await shot("Review");
  await page.setViewportSize({ width: 390, height: 850 });
  await shot("Mobile-Review");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(
      await page
        .locator("#purchase")
        .evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
    );
  }
  await db.exec(
    "reset role; update products set price=60000 where price=59900;set role authenticated",
  );
  await page.click("#place");
  await page.locator("#problem").waitFor();
  assert.match(await page.textContent("#problem"), /changed/);
  assert.equal((await query("select * from orders")).length, 0);
  await page.reload();
  await page.click("#checkout-btn");
  await page.selectOption("#saved", { index: 1 });
  await page.click("#continue");
  await page.locator("#place").evaluate((b) => {
    b.click();
    b.click();
  });
  await page.locator("#receipt").waitFor();
  assert.equal(calls, 2);
  assert.equal((await query("select * from cart_items")).length, 0);
  await page.click("#track");
  await page.getByText("Cancel order", { exact: true }).click();
  await page.getByText("Keep order").click();
  await page.getByText("Cancel order", { exact: true }).click();
  await page.getByText("Confirm cancellation").click();
  await page.locator(".tag.cancelled").waitFor();
  assert.equal(
    (await query("select status from orders"))[0].status,
    "cancelled",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Passed checkout validation, saved address, review, stale price, duplicate click, order receipt and cancellation",
  );
} finally {
  await db.close();
  await browser.close();
  await server.close();
}
