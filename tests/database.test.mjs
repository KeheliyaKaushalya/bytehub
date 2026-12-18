import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("ByteHub database", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const run = (sql) => db.exec(sql);
  const value = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
  const buyer = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const admin = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
  const login = (id) =>
    run("set role authenticated; set request.jwt.claim.sub='" + id + "'");
  await run(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql as $$ select current_setting('request.jwt.claim.sub',true)::uuid $$;
 grant usage on schema auth to anon,authenticated;`);
  for (const f of [
    "migrations/001_foundation",
    "migrations/002_accounts",
    "sample",
  ])
    await run(readFileSync("supabase/" + f + ".sql", "utf8"));
  await run(`insert into auth.users values ('${buyer}','{"is_admin":true}'),('${admin}','{}');
 update user_profiles set is_admin=true where id='${admin}';set role anon`);
  const product = await value("select id from products");
  const checkout = (price) =>
    run(`select checkout_cart('{"${product}":[2,${price}]}')`);
  await t.test("public browsing only", async () => {
    await assert.rejects(run("delete from categories"), /permission denied/);
    await assert.rejects(checkout(95000), /permission denied/);
  });
  await login(buyer);
  await t.test("profile isolation and no self promotion", async () => {
    assert.equal(await value("select count(*)::int from user_profiles"), 1);
    assert.equal(await value("select bytehub_admin()"), false);
    await assert.rejects(
      run("update user_profiles set is_admin=true"),
      /permission denied/,
    );
    await assert.rejects(
      run(`select set_admin('${buyer}',true)`),
      /Access denied/,
    );
    await assert.rejects(
      run("insert into categories(name) values ('Test')"),
      /row-level/,
    );
    await assert.rejects(
      run(`insert into cart_items values('${admin}','${product}',1)`),
      /row-level/,
    );
  });
  await t.test(
    "reject forged prices, direct order writes and overselling",
    async () => {
      await assert.rejects(
        run(`insert into orders(user_id,total_amount) values('${buyer}',1)`),
        /permission denied/,
      );
      await run(`insert into cart_items values('${buyer}','${product}',4)`);
      await assert.rejects(checkout(95000), /Insufficient stock/);
      await run("update cart_items set quantity=2");
      await assert.rejects(checkout(1), /changed cart/);
      assert.equal(await value("select stock_quantity from products"), 3);
      assert.equal(await value("select quantity from cart_items"), 2);
    },
  );
  await t.test(
    "address book is private even from other signed-in admins",
    async () => {
      await run(
        "insert into saved_addresses(label,address) values ('Home','Colombo 07')",
      );
      await run(
        "update user_profiles set address='Colombo 07' where id=auth.uid()",
      );
      await login(admin);
      assert.equal(await value("select count(*)::int from saved_addresses"), 0);
      await run("delete from saved_addresses");
      await login(buyer);
      assert.equal(await value("select count(*)::int from saved_addresses"), 1);
      await assert.rejects(
        run("update saved_addresses set user_id='" + admin + "'"),
        /permission denied/,
      );
      await run(
        "update saved_addresses set label='Work';delete from saved_addresses",
      );
    },
  );
  await t.test("checkout once and preserve line prices", async () => {
    await checkout(95000);
    await run("update user_profiles set address='Kandy' where id=auth.uid()");
    assert.equal(
      await value("select delivery_address from orders"),
      "Colombo 07",
    );

    await assert.rejects(checkout(95000), /changed cart/);
    assert.equal(await value("select stock_quantity from products"), 1);
    assert.equal(await value("select total_amount::int from orders"), 190000);
    assert.equal(await value("select unit_price::int from order_items"), 95000);
    assert.equal(await value("select count(*)::int from cart_items"), 0);
    await run("update orders set status='delivered'");
    assert.equal(await value("select status from orders"), "pending");
  });
  await t.test(
    "admin controls, protected category and one-time restock",
    async () => {
      await login(admin);
      await assert.rejects(run("delete from categories"), /foreign key/);
      await run(
        "insert into categories(name) values('Storage');update categories set name='SSD' where name='Storage';delete from categories where name='SSD'",
      );
      await run(
        "update orders set status='cancelled';update orders set status='cancelled'",
      );
      await assert.rejects(run("update orders set status='pending'"), /closed/);
      assert.equal(await value("select stock_quantity from products"), 3);
      await run("delete from products");
      assert.equal(
        await value("select product_name from order_items"),
        "Demo GPU",
      );
    },
  );
});
