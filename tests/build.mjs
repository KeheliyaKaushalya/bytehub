import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
const read = (file) => readFileSync("dist/" + file, "utf8");
const home = read("index.html");
const robots = read("robots.txt");
const canonical = home.match(/rel="canonical" href="([^"]+)"/)?.[1];
const files = readdirSync(".").filter((f) => f.endsWith(".html"));
for (const file of files) {
  const html = read(file);
  assert.ok(
    html.indexOf("charset=") >= 0 && html.indexOf("charset=") < 1000,
    file,
  );
  if (
    /^(admin|login|register|forgot|reset|verify|cart|saved|dashboard|orders)/.test(
      file,
    )
  )
    assert.match(html, /content="noindex, nofollow"/, file);
  else {
    assert.match(html, /name="description"/, file);
    assert.match(html, /property="og:title"/, file);
    if (canonical) assert.match(html, /property="og:image"/, file);
  }
}
if (process.env.SITE_URL)
  assert.equal(canonical, new URL(process.env.SITE_URL).origin + "/");
if (canonical) {
  assert.ok(robots.includes("Sitemap: " + canonical + "sitemap.xml"));
  const xml = read("sitemap.xml");
  assert.ok(xml.includes("<loc>" + canonical + "products.html</loc>"));
  assert.doesNotMatch(xml, /\/(?:admin|cart|saved|login|dashboard|orders)[.-]/);
}
const scripts = [
  ...new Set(
    [...home.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map(
      (m) => m[1],
    ),
  ),
];
assert.ok(scripts.length);
const js = scripts.reduce((n, f) => n + gzipSync(read(f)).length, 0);
assert.ok(js < 85000, "Homepage initial JS exceeds 85 KB gzip");
for (const [file, budget] of [
  ["tower.webp", 200000],
  ["tower-small.webp", 60000],
  ["components.webp", 200000],
  ["share.jpg", 180000],
]) {
  assert.ok(statSync("dist/image/" + file).size < budget, file);
}
console.log(
  files.length +
    " pages checked. Initial homepage scripts " +
    js +
    " bytes gzip.",
);
