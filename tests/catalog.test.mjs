import test from "node:test";
import assert from "node:assert/strict";
import { setup, search } from "./catalog-db.mjs";
import { readFileSync } from "node:fs";
test("Catalog queries", async (t) => {
  const db = await setup();
  t.after(() => db.close());
  await db.exec(
    "update products set brand='Custom' where name='Samsung 990 Pro 2TB'",
  );
  await db.exec(readFileSync("supabase/migrations/003_catalog.sql", "utf8"));
  await db.exec("set role anon");
  const all = await search(db);
  await t.test("stable pages and metadata", async () => {
    assert.equal(all.total, 36);
    assert.equal(all.categories.length, 12);
    assert.ok(all.brands.includes("Custom"));
    const ids = new Set();
    for (let page_no = 1; page_no <= 3; page_no++)
      for (const p of (await search(db, { page_no })).items) ids.add(p.id);
    assert.equal(ids.size, 36);
    assert.equal((await search(db, { suggestions: true })).items.length, 5);
  });
  await t.test("multi-term and literal search", async () => {
    assert.equal((await search(db, { q: " 7600  RyZeN " })).total, 1);
    assert.equal((await search(db, { q: "%_" })).total, 0);
    assert.equal((await search(db, { q: "AM5" })).total, 2);
  });
  await t.test(
    "brand and category combinations, price boundaries and availability",
    async () => {
      assert.equal(
        (
          await search(db, {
            makers: ["intel", "amd"],
            category_ids: [
              all.categories.find((c) => c.name === "Processors").id,
            ],
          })
        ).total,
        3,
      );
      assert.equal((await search(db, { available: true })).total, 34);
      assert.equal((await search(db, { picks: true })).total, 8);
      assert.equal(
        (await search(db, { min_price: 9500, max_price: 9500 })).total,
        1,
      );
      assert.equal(
        (await search(db, { ordering: "low" })).items[0].price,
        4900,
      );
      assert.equal(
        (await search(db, { ordering: "high" })).items[0].price,
        249900,
      );
    },
  );
  await t.test("catalog beyond 1000 records", async () => {
    await db.exec(
      "reset role;insert into products(category_id,name,price,stock_quantity) select (select id from categories limit 1),'More '||n,1,1 from generate_series(1,1100) n;set role authenticated",
    );
    assert.equal((await search(db, { page_no: 95 })).items.length, 8);
  });
});
