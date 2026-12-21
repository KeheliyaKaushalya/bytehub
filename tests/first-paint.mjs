import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer, preview } from "vite";

process.env.VITE_SUPABASE_URL = "https://fixture.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "sb_publishable_fixture";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  for (const mode of ["dev", "preview"]) {
    const options = { host: "127.0.0.1", port: 5231, strictPort: true };
    const server =
      mode === "dev"
        ? await createServer({ server: options })
        : await preview({ preview: options });
    try {
      if (mode === "dev") await server.listen();
      const base = server.resolvedUrls.local[0];
      for (const width of [390, 1440]) {
        const page = await browser.newPage({
          viewport: { width, height: 850 },
        });
        // Routing disables the HTTP cache. A failed script must never leave raw HTML.
        await page.route("**/*", (r) =>
          r.request().resourceType() === "script" ||
          !r.request().url().startsWith(base)
            ? r.abort()
            : r.continue(),
        );
        for (const file of ["index", "products", "about", "admin-orders"]) {
          await page.goto(base + file + ".html");
          if (file === "index") await page.reload();
          const info = await page.evaluate(async () => {
            const fonts = await Promise.all(
              [400, 600, 700].map((w) =>
                document.fonts.load(w + " 16px Poppins"),
              ),
            );
            return {
              fonts: fonts.every((f) => f.length > 0),
              height: document.querySelector("#mast")?.offsetHeight,
              footer: !!document.querySelector("#foot .wordmark"),
              admin: !!document.querySelector("aside nav a.active"),
              catalog:
                document.querySelector(".catalog-head") &&
                getComputedStyle(document.querySelector(".catalog-head"))
                  .display,
              story:
                document.querySelector(".story") &&
                getComputedStyle(document.querySelector(".story"))
                  .backgroundImage,
            };
          });
          assert.ok(info.fonts, file + " fonts");
          if (file === "admin-orders") assert.ok(info.admin);
          else assert.ok(info.height > 60 && info.footer, file + " navigation");
          if (file === "products") assert.equal(info.catalog, "flex");
          if (file === "about") assert.match(info.story, /tower/);
        }
        await page.close();
        console.log(
          mode,
          width,
          "initial styles, fonts and navigation passed without JS",
        );
      }
    } finally {
      await server.close();
    }
  }
} finally {
  await browser.close();
}
