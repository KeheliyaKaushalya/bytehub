import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { adminDB, user } from "./admin-db.mjs";
process.env.VITE_SUPABASE_URL = "https://fixture.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "test-only";
const db = await adminDB();
const server = await createServer({
  server: { host: "127.0.0.1", port: 5197, strictPort: true },
  envDir: false,
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  await db.exec(`reset role;
 with ranked as (select *,row_number() over(order by price desc) n from products where price>=15000),
 demo as (select gen_random_uuid() order_id,r.id,r.name,r.price,now()-(i*interval '17 hours') stamp,i from generate_series(0,41) i join ranked r on r.n=(i*7%19)+1),
 placed as (insert into orders(id,user_id,total_amount,status,created_at,status_changed_at)
 select order_id,'${user}',price,case when i in(0,3,4,8) then 'pending' when i=1 then 'shipped' else 'delivered' end,stamp,stamp from demo returning id)
 insert into order_items(order_id,product_id,product_name,unit_price,quantity) select d.order_id,d.id,d.name,d.price,1 from demo d join placed p on p.id=d.order_id;
 set role authenticated;`);
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1040 },
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    (id) =>
      localStorage.setItem(
        "sb-fixture-auth-token",
        JSON.stringify({
          user: { id },
          access_token: "test-session",
          refresh_token: "refresh",
          expires_at: Date.now() / 1000 + 3600,
        }),
      ),
    user,
  );
  const query = async (sql, args = []) => (await db.query(sql, args)).rows;
  let stale = false;
  await page.route("https://fixture.supabase.co/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      name = url.pathname.split("/").pop(),
      args = req.postDataJSON() || {};
    let json = [];
    if (name === "user_profiles") json = { is_admin: true };
    if (name === "admin_overview")
      json = (await query("select admin_overview($1) x", [args.days]))[0].x;
    if (name === "admin_inventory")
      json = (
        await query("select admin_inventory($1,$2,$3) x", [
          args.term,
          args.bucket,
          args.page_no,
        ])
      )[0].x;
    if (name === "stock_history")
      json = await query(
        "select * from stock_history where product_id=$1 order by id desc",
        [url.searchParams.get("product_id").slice(3)],
      );
    if (name === "products" && req.method() === "PATCH") {
      const params = ["id", "stock_quantity", "reorder_point"].map((k) =>
        url.searchParams.get(k).slice(3),
      );
      json = stale
        ? []
        : await query(
            "update products set stock_quantity=$1,reorder_point=$2 where id=$3 and stock_quantity=$4 and reorder_point=$5 returning id",
            [args.stock_quantity, args.reorder_point, ...params],
          );
    }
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
  await page.goto("http://127.0.0.1:5197/admin.html");
  await page.waitForSelector("#dashboard");
  assert.equal(await page.innerText("#pending"), "4");
  await shot("Overview");
  await page.selectOption("#period", "7");
  await page.waitForFunction(
    () => document.querySelectorAll(".bars span").length === 7,
  );
  await page.locator("#alertsList button").filter({ hasText: "NZXT" }).click();
  await page.fill("#qty", "14");
  await page.fill("#point", "3");
  await page.click("#save");
  await page.getByText(/Saved changes to/).waitFor();
  await page.click("#stockLink");
  await page.waitForSelector("#items button");
  await shot("Inventory");
  await page.click("#next");
  await page.getByText("13–24 of 36").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.fill("#term", "NZXT");
  await page.getByText("1–1 of 1").waitFor();
  await page.locator("#items button").first().click();
  await page.getByText(/0 → 14 units/).waitFor();
  await shot("Stock");
  stale = true;
  await page.fill("#qty", "16");
  await page.click("#save");
  await page.getByText(/Product changed/).waitFor();
  await page.click("#cancel");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.click("#dashLink");
  await page.waitForSelector("#dashboard");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await shot("Admin-Mobile");
  assert.deepEqual(errors, []);
  console.log(
    "Passed admin overview, period, inventory search, paging, adjustment, history, stale update and mobile checks",
  );
} finally {
  await browser.close();
  await server.close();
  await db.close();
}
