import { setup } from "./catalog-db.mjs";
import { readFileSync } from "node:fs";
export const user = "aa000000-0000-4000-8000-000000000001";
export async function adminDB() {
  const db = await setup();
  for (const f of ["004_checkout", "005_builder", "006_admin"])
    await db.exec(readFileSync("supabase/migrations/" + f + ".sql", "utf8"));
  await db.exec(`insert into auth.users values ('${user}','{}');
 update user_profiles set is_admin=true where id='${user}';
 set role authenticated;set request.jwt.claim.sub='${user}'`);
  return db;
}
