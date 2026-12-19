import { adminDB } from "./admin-db.mjs";
import { readFileSync } from "node:fs";
export const buyer = "aa000000-0000-4000-8000-000000000002",
  other = "aa000000-0000-4000-8000-000000000003";
export async function shoppingDB() {
  const db = await adminDB();
  await db.exec(`reset role;
 create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);
 insert into auth.users values ('${buyer}','{}'),('${other}','{}');`);
  for (const f of ["007_products", "008_shopping"])
    await db.exec(readFileSync("supabase/migrations/" + f + ".sql", "utf8"));
  return db;
}
