import test from "node:test";
import assert from "node:assert/strict";
import { siteOrigin, sitemap, productIds, seo } from "../seo.mjs";
const site = "https://bytehub.example";
test("Only public pages have canonical paths in the sitemap", () => {
  assert.equal(siteOrigin(""), "");
  assert.equal(siteOrigin(site + "/"), site);
  for (const url of [
    "http://store.example",
    "https://store.example/path",
    "https://user@store.example",
    "https://store.example?key=value",
  ])
    assert.throws(() => siteOrigin(url));
  const xml = sitemap(site, ["a", "a", "b"]);
  assert.equal(xml.match(/<loc>/g).length, 10);
  assert.doesNotMatch(xml, /cart|saved|admin|login|orders|dashboard/);
  assert.match(xml, /product-detail.html\?id=a/);
});
test("No public domain means no fake sitemap or canonical URL", async () => {
  const files = {};
  const plugin = seo({}, {});
  await plugin.generateBundle.call({
    emitFile: ({ fileName, source }) => (files[fileName] = source),
  });
  assert.deepEqual(Object.keys(files), ["robots.txt"]);
  assert.doesNotMatch(files["robots.txt"], /Sitemap/);
  assert.ok(
    !plugin
      .transformIndexHtml("<title>Home</title>", { filename: "index.html" })
      .tags.some((t) => t.attrs.rel === "canonical"),
  );
});
test("Product sitemap uses ID-only requests and refuses incomplete results", async () => {
  const api = { origin: site, key: "fixture" };
  const ids = await productIds(api, async (url, init) => {
    const param = new URL(url).searchParams;
    assert.equal(param.get("select"), "id");
    assert.equal(init.headers.apikey, "fixture");
    const batch = [[{ id: "a" }], [{ id: "b" }], []][
      Number(param.get("offset"))
    ];
    return Response.json(batch);
  });
  assert.deepEqual(ids, ["a", "b"]);
  await assert.rejects(
    productIds(api, async () => new Response(null, { status: 503 })),
  );
  await assert.rejects(
    productIds(api, async () => Response.json([{ id: "a" }, { id: "a" }])),
  );
});
