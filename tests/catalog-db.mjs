import { PGlite } from "@electric-sql/pglite";
import { readFileSync as read } from "node:fs";
export async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql as $$ select current_setting('request.jwt.claim.sub',true)::uuid $$;
 grant usage on schema auth to anon,authenticated;`);
  for (const f of [
    "migrations/001_foundation",
    "migrations/002_accounts",
    "catalog",
    "migrations/003_catalog",
  ])
    await db.exec(read("supabase/" + f + ".sql", "utf8"));
  return db;
}
export async function search(db, options = {}) {
  const args = {
    q: "",
    category_ids: [],
    makers: [],
    min_price: null,
    max_price: null,
    available: false,
    picks: false,
    ordering: "featured",
    page_no: 1,
    suggestions: false,
    ...options,
  };
  return (
    await db.query(
      "select public.search_catalog($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as result",
      Object.values(args),
    )
  ).rows[0].result;
}
