import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { shoppingDB, buyer, other } from "./shopping-db.mjs";
process.env.VITE_SUPABASE_URL = "https://fixture.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "test-only";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5199, strictPort: true },
  envDir: false,
});
await server.listen();
const db = await shoppingDB();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const query = async (sql, args = []) => (await db.query(sql, args)).rows;
  const rows = await query(
    "select p.*,json_build_object('name',c.name) categories from products p join categories c on p.category_id=c.id where builder_slot='cpu' order by price",
  );
  const item = rows[0].id;
  await db.exec(`insert into orders(user_id,total_amount,status) values ('${buyer}',32900,'delivered'),('${other}',32900,'delivered');
 insert into order_items(order_id,product_id,product_name,unit_price,quantity) select id,'${item}','Processor',32900,1 from orders;
 set role authenticated;set request.jwt.claim.sub='${other}';
 select rate_product('${item}',4,'A good upgrade for my existing AM4 board. I updated the BIOS before installing it.');
 set request.jwt.claim.sub='${buyer}'`);
  const page = await browser.newPage({
    viewport: { width: 1440, height: 970 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(18000);
  const base = "http://127.0.0.1:5199/";
  const shot = async (name) => {
    if (process.env.SHOTS) {
      await page.evaluate(() => {
        scrollTo(0, 0);
        return document.fonts.ready;
      });
      await page.screenshot({
        path: "../ByteHub-" + name + ".png",
        fullPage: true,
      });
    }
  };
  await page.route("https://fixture.supabase.co/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      name = url.pathname.split("/").pop(),
      q = url.searchParams,
      args = req.postDataJSON() || {};
    let json = [];
    if (name === "products")
      json = q.get("id")?.startsWith("eq.")
        ? rows.find((r) => r.id === q.get("id").slice(3))
        : rows.filter((r) => q.get("id")?.includes(r.id));
    if (name === "user_profiles") json = { is_admin: false };
    if (name === "user") json = { id: buyer };
    if (name === "wishlist") {
      if (req.method() === "GET")
        json = await query(
          "select product_id from wishlist order by saved_at desc",
        );
      if (req.method() === "POST")
        for (const row of [args].flat())
          await query("insert into wishlist(product_id) values($1)", [
            row.product_id,
          ]);
      if (req.method() === "DELETE")
        await query("delete from wishlist where product_id=$1", [
          q.get("product_id").slice(3),
        ]);
    }
    if (name === "read_reviews")
      json = (
        await query("select read_reviews($1,$2) x", [args.item, args.page_no])
      )[0].x;
    if (name === "rate_product")
      await query("select rate_product($1,$2,$3)", [
        args.item,
        args.stars,
        args.comment_text,
      ]);
    if (name === "remove_review")
      await query("select remove_review($1)", [args.review_id]);
    if (name === "product_ratings")
      json = (
        await query("select product_ratings($1::uuid[]) x", [args.items])
      )[0].x;
    await route.fulfill({ json });
  });
  for (const row of rows) {
    await page.goto(base + "product-detail.html?id=" + row.id);
    await page.click("#pickTools button:first-child");
    await page.click("#pickTools button:last-child");
  }
  await page.click("#compareTray");
  await page.waitForSelector(".matrix");
  assert.equal(await page.locator(".matrix tr:first-child a").count(), 3);
  await shot("Compare");
  await page.setViewportSize({ width: 390, height: 844 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByText("Remove", { exact: true }).first().click();
  await page.waitForFunction(
    () => document.querySelectorAll(".matrix tr:first-child a").length === 2,
  );
  await page.click('a[href="#recent"]');
  await page.getByText("Clear history").click();
  await page.getByText("No recent views").waitFor();
  await page.click('a[href="#wishlist"]');
  await page.waitForSelector(".product-card");
  assert.equal(await page.locator(".product-card").count(), 3);
  await page.waitForSelector(".miniRating:not(:empty)");
  await shot("Saved-Mobile");
  await page.evaluate(
    (id) =>
      localStorage.setItem(
        "sb-fixture-auth-token",
        JSON.stringify({
          user: { id },
          access_token: "test",
          refresh_token: "refresh",
          expires_at: Date.now() / 1000 + 3600,
        }),
      ),
    buyer,
  );
  await page.reload();
  await page.getByText("Import guest wishlist").click();
  await page.waitForSelector(".product-card");
  assert.equal((await query("select * from wishlist")).length, 3);
  await page.locator(".pickActions button:first-child").first().click();
  await page.waitForFunction(
    () => document.querySelectorAll(".product-card").length === 2,
  );
  assert.equal((await query("select * from wishlist")).length, 2);
  await page.setViewportSize({ width: 1440, height: 970 });
  await page.goto(base + "product-detail.html?id=" + item);
  await page.selectOption("#reviews select", "5");
  await page.fill(
    "#reviews textarea",
    "The stock cooler fits my compact case. No issues with my DDR4 kit.",
  );
  await page.click("#reviews .publish");
  await page.getByText("Update review").waitFor();
  await shot("Reviews");
  await page.selectOption("#reviews select", "3");
  await page.fill("#reviews textarea", "<b>Edited</b>");
  await page.click("#reviews .publish");
  await page.getByText("<b>Edited</b>", { exact: true }).last().waitFor();
  assert.equal(await page.locator(".reviewList p b").count(), 0);
  page.once("dialog", (d) => d.accept());
  await page.getByText("Delete my review").click();
  await page.getByText("Publish review").waitFor();
  assert.equal(await page.locator(".reviewList article").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Passed guest wishlist, comparison, history clearing, mobile layout, account import and review create/edit/delete.",
  );
} finally {
  await browser.close();
  await db.close();
  await server.close();
}
