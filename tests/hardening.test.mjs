import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shoppingDB, buyer, other } from "./shopping-db.mjs";
import { user } from "./admin-db.mjs";
test("Phase 11 access rules", async (t) => {
  const db = await shoppingDB();
  try {
    await db.exec(
      "insert into contacts(name,email,message) values ('A','legacy','Historical message')",
    );
    await db.exec(
      readFileSync("supabase/migrations/009_hardening.sql", "utf8"),
    );
    const login = (id) =>
      db.exec("set role authenticated;set request.jwt.claim.sub='" + id + "'");
    const role = (id, on) => db.query("select set_admin($1,$2)", [id, on]);
    const history = async () =>
      (
        await db.query(
          "select actor_id,target_id,enabled from admin_role_events order by changed_at",
        )
      ).rows;
    await t.test("Guest messages are bounded and private", async () => {
      await db.exec("set role anon");
      const send = (
        name = "Alex",
        email = "a@example.test",
        subject = null,
        msg = "Order status",
      ) =>
        db.query(
          "insert into contacts(name,email,subject,message) values ($1,$2,$3,$4)",
          [name, email, subject, msg],
        );
      await send();
      for (const args of [
        ["  "],
        ["Alex", "invalid"],
        ["Alex", "a@b.lk", "x".repeat(161)],
        ["Alex", "a@b.lk", null, "x".repeat(4001)],
        ["Alex", "a@b.lk", null, "\t".repeat(12)],
      ])
        await assert.rejects(send(...args), { code: "23514" });
      await assert.rejects(db.query("select * from contacts"), {
        code: "42501",
      });
      await assert.rejects(history(), { code: "42501" });
    });
    await t.test(
      "Only admins can change another role and read the log",
      async () => {
        await login(buyer);
        await assert.rejects(role(other, true), /Access denied/);
        await login(user);
        assert.equal((await db.query("select * from contacts")).rows.length, 2);
        await assert.rejects(role(user, false), /Access denied/);
        await role(buyer, true);
        await role(buyer, true);
        assert.deepEqual(await history(), [
          { actor_id: user, target_id: buyer, enabled: true },
        ]);
        await assert.rejects(db.exec("delete from admin_role_events"), {
          code: "42501",
        });
        await assert.rejects(
          db.exec("insert into admin_role_events default values"),
          { code: "42501" },
        );
        await role(buyer, false);
        assert.equal((await history()).length, 2);
        await login(buyer);
        assert.deepEqual(await history(), []);
        await assert.rejects(role(other, true), /Access denied/);
      },
    );
  } finally {
    await db.close();
  }
});
