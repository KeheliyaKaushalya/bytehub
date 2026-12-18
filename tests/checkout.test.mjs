import { setup } from "./catalog-db.mjs";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

test("Phase 5 order transaction", async (t) => {
  const db = await setup();
  t.after(() => db.close());
  const run = (sql) => db.exec(sql);
  const value = async (sql, args = []) =>
    Object.values((await db.query(sql, args)).rows[0])[0];
  const buyer = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    other = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
  const login = (id) =>
    run("set role authenticated;set request.jwt.claim.sub='" + id + "'");
  await run(
    "insert into auth.users(id) values('" +
      buyer +
      "'),('" +
      other +
      "');update user_profiles set is_admin=true where id='" +
      other +
      "'",
  );
  const migration = readFileSync(
    "supabase/migrations/004_checkout.sql",
    "utf8",
  );
  await run(migration);
  const id = await value("select id from products where price=9500");
  const stock = () =>
    value("select stock_quantity from products where id=$1", [id]);
  const initial = await stock();
  const add = () => run(`insert into cart_items values('${buyer}','${id}',2)`);
  const place = (key = buyer, price = 9500, phone = "077 123 4567") =>
    value(
      "select place_order($1,$2,'Test Buyer',$3,'14 Test Street, Colombo','Call on arrival')",
      [JSON.stringify({ [id]: [2, price] }), key, phone],
    );
  const cancel = (order) => value("select cancel_pending_order($1)", [order]);
  await run("set role anon");
  await assert.rejects(place(), /permission denied/);
  await login(buyer);
  await add();
  await t.test(
    "reject bypass, invalid details and changed totals",
    async () => {
      await assert.rejects(
        run("select checkout_cart('{}')"),
        /permission denied/,
      );
      await assert.rejects(place(buyer, 9500, "000"), /Invalid delivery/);
      await assert.rejects(place(buyer, 1), /changed cart/);
      assert.equal(await stock(), initial);
      assert.equal(await value("select quantity from cart_items"), 2);
    },
  );
  const order = await place();
  await t.test(
    "retry returns one order with unchanged delivery details",
    async () => {
      assert.equal(await place(), order);
      assert.equal(await stock(), initial - 2);
      assert.equal(await value("select count(*)::int from orders"), 1);
      assert.equal(
        await value("select recipient_phone from orders"),
        "0771234567",
      );
      assert.equal(
        await value("select delivery_address from orders"),
        "14 Test Street, Colombo",
      );
      assert.equal(await value("select total_amount::int from orders"), 19000);
      assert.equal(await value("select count(*)::int from cart_items"), 0);
    },
  );
  await t.test(
    "only the purchaser can cancel a pending order once",
    async () => {
      await login(other);
      await assert.rejects(cancel(order), /unavailable/);
      await login(buyer);
      await cancel(order);
      await assert.rejects(cancel(order), /unavailable/);
      assert.equal(await stock(), initial);
    },
  );
  await t.test(
    "only forward fulfillment transitions and no late customer cancellation",
    async () => {
      await add();
      const second = await place(other);
      const status = (s) =>
        run("update orders set status='" + s + "' where id='" + second + "'");
      await login(other);
      await assert.rejects(status("delivered"), /invalid/);
      await status("processing");
      await login(buyer);
      await assert.rejects(cancel(second), /unavailable/);
      await login(other);
      await status("shipped");
      await assert.rejects(status("cancelled"), /invalid/);
      await status("delivered");
      await assert.rejects(status("pending"), /closed/);
      assert.equal(await stock(), initial - 2);
    },
  );
});
