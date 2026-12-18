import { adminDB, user } from "./admin-db.mjs";
import test from "node:test";
import assert from "node:assert/strict";
test("Admin metrics, alert boundaries, concurrent stock edits and access control", async () => {
  const db = await adminDB();
  const first = async (sql) => (await db.query(sql)).rows[0];
  const overview = async () => (await first("select admin_overview(7) x")).x;
  const inventory = async () =>
    (await first("select admin_inventory('Ryzen 5 7600','low',1) x")).x;
  try {
    const s = await overview();
    assert.equal(s.products, 36);
    assert.equal(s.total, 0);
    assert.equal(s.series.length, 7);
    assert.equal(
      (await first("select admin_inventory() x")).x.items.length,
      12,
    );
    await db.exec(`reset role;insert into orders(user_id,total_amount,status,created_at,status_changed_at) values
 ('${user}',900,'delivered',now()-interval '60 days',now()),
 ('${user}',50,'delivered',now()-interval '20 days',null),
 ('${user}',75,'cancelled',now(),now()),('${user}',80,'pending',now(),null);
 insert into order_items(order_id,product_name,unit_price,quantity) select id,'Kit',450,2 from orders where total_amount=900;
 set role authenticated;`);
    const a = await overview();
    assert.equal(a.total, 900);
    assert.equal(a.leaders[0].units, 2);
    assert.equal(a.pending, 1);
    assert.equal(a.series.at(-1).amount, 900);
    assert.equal((await first("select admin_overview(30) x")).x.total, 950);
    await assert.rejects(first("select admin_overview(0)"));
    const update =
      "update products set stock_quantity=4,reorder_point=4 where name='AMD Ryzen 5 7600' and stock_quantity=8 returning id";
    assert.ok(await first(update));
    assert.equal(await first(update), undefined);
    assert.equal((await inventory()).total, 1);
    assert.equal(
      (await first("select after_qty from stock_history")).after_qty,
      4,
    );
    await db.exec(
      "set request.jwt.claim.sub='aa000000-0000-4000-8000-000000000002'",
    );
    await assert.rejects(overview());
    await assert.rejects(inventory());
    assert.equal(await first("select * from stock_history"), undefined);
    assert.equal(
      await first("update products set reorder_point=1 returning id"),
      undefined,
    );
    await db.exec("set role anon");
    await assert.rejects(overview());
  } finally {
    await db.close();
  }
});
