import test from "node:test";
import assert from "node:assert/strict";
import { buyer, other, shoppingDB } from "./shopping-db.mjs";
import { user } from "./admin-db.mjs";
test("Private wishlists and delivered-purchase reviews", async () => {
  const db = await shoppingDB();
  try {
    const first = async (sql) => (await db.query(sql)).rows[0];
    const [a, b] = (await db.query("select id from products limit 2")).rows.map(
      (r) => r.id,
    );
    const login = (id) =>
      db.exec(`set role authenticated;set request.jwt.claim.sub='${id}'`);
    const rate = (n, body = "Test") =>
      db.query("select rate_product($1,$2,$3)", [a, n, body]);
    const report = async () => (await first(`select read_reviews('${a}') r`)).r;
    await db.exec(`insert into orders(user_id,total_amount,status) values('${buyer}',120,'pending');
 insert into order_items(order_id,product_id,product_name,unit_price,quantity) select id,'${a}','Kit',120,1 from orders`);
    await login(buyer);
    await db.exec(`insert into wishlist(product_id) values('${a}')`);
    await assert.rejects(
      db.exec(
        `insert into wishlist(user_id,product_id) values('${other}','${b}')`,
      ),
    );
    await assert.rejects(rate(5));
    await db.exec(
      "reset role;update orders set status='processing';update orders set status='shipped';update orders set status='delivered'",
    );
    await login(buyer);
    assert.equal((await report()).eligible, true);
    await assert.rejects(db.exec(`select rate_product('${b}',5,'')`));
    await assert.rejects(rate(0));
    await assert.rejects(rate(6));
    await assert.rejects(rate(3, "x".repeat(1201)));
    await rate(4);
    await rate(5, "Edited");
    const r = await report();
    assert.equal(r.count, 1);
    assert.equal(r.own.body, "Edited");
    const remove = () => db.exec(`select remove_review('${r.own.id}')`);
    await login(other);
    assert.equal(await first("select * from wishlist"), undefined);
    await db.exec("delete from wishlist");
    await assert.rejects(remove());
    await assert.rejects(rate(3));
    await db.exec("set role anon");
    await assert.rejects(db.exec("select * from wishlist"));
    await assert.rejects(db.exec("select * from product_reviews"));
    await assert.rejects(rate(4));
    const publicView = await report();
    assert.equal(publicView.own, null);
    assert(!JSON.stringify(publicView).includes(buyer));
    assert.equal(
      (await first(`select product_ratings(array['${a}'::uuid]) r`)).r[a].score,
      5,
    );
    await login(buyer);
    assert.equal((await first("select * from wishlist")).product_id, a);
    await remove();
    assert.equal((await report()).count, 0);
    await rate(4);
    await login(user);
    await db.exec(`select remove_review('${(await report()).rows[0].id}')`);
    assert.equal((await report()).count, 0);
    await db.exec(`delete from products where id='${a}'`);
    await login(buyer);
    assert.equal(await first("select * from wishlist"), undefined);
  } finally {
    await db.close();
  }
});
