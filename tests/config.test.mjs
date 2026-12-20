import { test } from "node:test";
import assert from "node:assert/strict";
import { configuration, responseHeaders } from "../security.mjs";
const origin = "https://fixture.supabase.co";
const key = "sb_publishable_fixture";
const env = { VITE_SUPABASE_URL: origin, VITE_SUPABASE_ANON_KEY: key };
const sample = (role) =>
  "header." +
  Buffer.from(JSON.stringify({ role })).toString("base64url") +
  ".placeholder";
test("Only paired public Supabase settings are accepted", () => {
  assert.deepEqual(configuration(env), { origin, key });
  assert.deepEqual(
    configuration({
      NEXT_PUBLIC_SUPABASE_URL: origin,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
    }),
    { origin, key },
  );
  assert.throws(() =>
    configuration({
      VITE_SUPABASE_URL: origin,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
    }),
  );
  assert.equal(
    configuration({ ...env, VITE_SUPABASE_ANON_KEY: sample("anon") }).key,
    sample("anon"),
  );
  for (const value of [
    "",
    "test-only",
    "sb_secret_fixture",
    sample("service_role"),
    sample("authenticated"),
    "a.b.c",
  ]) {
    assert.throws(
      () => configuration({ ...env, VITE_SUPABASE_ANON_KEY: value }),
      /publishable/,
    );
  }
});
test("Build restricts API origins and emits browser policy", () => {
  for (const url of [
    "http://example.com",
    "https://user@example.com",
    "https://example.com/path",
    "https://example.com?test",
    "https://*.example.com",
  ])
    assert.throws(() => configuration({ ...env, VITE_SUPABASE_URL: url }));
  const headers = responseHeaders(origin);
  const csp = headers["Content-Security-Policy"];
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /script-src 'self';/);
  assert.ok(
    csp.includes("connect-src 'self' " + origin + " wss://fixture.supabase.co"),
  );
  assert.equal(headers["Referrer-Policy"], "no-referrer");
});
