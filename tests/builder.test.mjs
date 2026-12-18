import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setup } from "./catalog-db.mjs";
import { inspect } from "../js/parts.js";
const spec = (builder_specs) => ({ builder_specs });
test("Builder distinguishes unknown specifications from component conflicts", () => {
  const build = {
    cpu: spec({ socket: "AM5", memory: "DDR5" }),
    board: spec({ socket: "AM4", memory: "DDR4", size: "ATX" }),
    ram: spec({ memory: "DDR5" }),
    case: spec({ boards: "Micro-ATX", clearance: "300" }),
    gpu: spec({ length: "301", minimum: "650" }),
    psu: spec({ watts: "550" }),
    ssd: spec({}),
    cooler: spec({ sockets: "AM4, AM5" }),
  };
  assert.equal(inspect(build).filter((x) => x.conflict).length, 5);
  assert.equal(inspect(build).filter((x) => !x.conflict).length, 1);
  build.board = spec({
    socket: "am5",
    memory: "DDR5",
    size: "Micro ATX",
    drives: "SATA,NVMe",
  });
  build.ssd = spec({ drive: "NVMe" });
  build.gpu = spec({ length: 300, minimum: 550 });
  assert.deepEqual(inspect(build), []);
});
test("Demo mapping and atomic customer cart additions", async () => {
  const db = await setup();
  try {
    for (const f of ["004_checkout", "005_builder"])
      await db.exec(readFileSync("supabase/migrations/" + f + ".sql", "utf8"));
    const query = async (sql) => (await db.query(sql)).rows;
    const rows = await query(
      "select id,price,builder_slot slot,builder_specs specs from products where builder_slot is not null order by id",
    );
    assert.equal(rows.length, 24);
    const parts = rows
      .filter((x) => ["cpu", "ram"].includes(x.slot))
      .slice(0, 2);
    const add = (items) =>
      db.query("select public.add_build($1::jsonb)", [JSON.stringify(items)]);
    const user = "12345678-1234-1234-1234-123456789012";
    await db.exec(
      `insert into auth.users values ('${user}','{}'); update products set stock_quantity=1 where id='${parts[1].id}';set role anon`,
    );
    await assert.rejects(add(parts));
    await db.exec(`set role authenticated;set request.jwt.claim.sub='${user}'`);
    await assert.rejects(add([parts[0], { ...parts[1], price: 1 }]));
    assert.equal((await query("select * from cart_items")).length, 0);
    await add(parts);
    await assert.rejects(add(parts));
    assert.deepEqual(
      (await query("select quantity from cart_items")).map((r) => r.quantity),
      [1, 1],
    );
    await add([parts[0]]);
    assert.equal(
      (await query("select max(quantity) n from cart_items"))[0].n,
      2,
    );
  } finally {
    await db.close();
  }
});
