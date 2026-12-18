import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adminDB } from "./admin-db.mjs";
test("Variant inventory, stale product edits and catalog upload permissions", async () => {
  const db = await adminDB();
  try {
    await db.exec(`reset role;create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated;
 grant insert on storage.objects to authenticated;`);
    await db.exec(readFileSync("supabase/migrations/007_products.sql", "utf8"));
    await db.exec("set role authenticated");
    const first = async (sql) => (await db.query(sql)).rows[0];
    assert.equal((await first("select count(*) n from products")).n, 36);
    const set =
      "update products set sku='RAM-16',variant_group='Desktop memory',variant_label='16 GB',specifications='{\"Speed\":\"3200 MT/s\"}',gallery='{https://example.test/image.jpg}' where name like 'Kingston Fury%' and product_version=1 returning id,product_version";
    const product = await first(set);
    assert.equal(product.product_version, 2);
    assert.equal(await first(set), undefined);
    const add =
      "insert into products(name,category_id,price,stock_quantity,sku,variant_group,variant_label) select 'Memory 32 GB',category_id,23000,9,'RAM-32',variant_group,'32 GB' from products where sku='RAM-16'";
    await assert.rejects(db.exec(add.replace("RAM-32", "ram-16")));
    await assert.rejects(db.exec(add.replace("'32 GB'", "'16 gb'")));
    await db.exec(add);
    await db.exec("update products set stock_quantity=2 where sku='RAM-32'");
    assert.equal(
      (await first("select stock_quantity from products where sku='RAM-16'"))
        .stock_quantity,
      16,
    );
    await assert.rejects(
      db.exec("update products set variant_label=null where sku='RAM-16'"),
    );
    const upload =
      "insert into storage.objects values('bytehub-catalog','00000000-0000-0000-0000-000000000000.png')";
    await db.exec(upload);
    await assert.rejects(db.exec(upload.replace(".png", ".svg")));
    await db.exec(
      "set request.jwt.claim.sub='aa000000-0000-4000-8000-000000000002'",
    );
    await assert.rejects(db.exec(upload));
    assert.equal(
      await first("update products set sku=null returning id"),
      undefined,
    );
    assert.equal(
      (
        await first(
          "select count(*) n from products where variant_group='Desktop memory'",
        )
      ).n,
      2,
    );
  } finally {
    await db.close();
  }
});
