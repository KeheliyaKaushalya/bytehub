import { initialLayout } from "./layout.mjs";
import { seo } from "./seo.mjs";
import { readdirSync } from "node:fs";
import { loadEnv } from "vite";
import { configuration, responseHeaders } from "./security.mjs";
export default ({ mode, command, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), [
    "SITE_URL",
    "SITEMAP_PRODUCTS",
    "VITE_SUPABASE_",
    "NEXT_PUBLIC_SUPABASE_",
  ]);
  const { origin, key } = configuration(env, command === "build" || isPreview);
  const headers = responseHeaders(origin);
  return {
    envPrefix: "BYTEHUB_PUBLIC_",
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(origin),
      "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(key),
    },
    server: { headers: responseHeaders(origin, true) },
    preview: { headers },
    plugins: [
      initialLayout(),
      seo(env, { origin, key }),
      {
        name: "bytehub-static-headers",
        apply: "build",
        generateBundle() {
          const source =
            "/*\n" +
            Object.entries(headers)
              .map(([name, value]) => "  " + name + ": " + value + "\n")
              .join("");
          this.emitFile({ type: "asset", fileName: "_headers", source });
        },
      },
    ],
    build: {
      rolldownOptions: {
        input: readdirSync(".").filter((file) => file.endsWith(".html")),
      },
    },
  };
};
