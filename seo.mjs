const pages = {
  "index.html": [
    "PC Components & Accessories in Sri Lanka | ByteHub",
    "Shop PC hardware in Sri Lankan rupees. Compare components, check availability and build a compatible PC with ByteHub.",
  ],
  "about.html": [
    "About ByteHub | PC Hardware in Sri Lanka",
    "Learn how ByteHub helps you compare hardware, plan your build and get help choosing PC parts.",
  ],
  "products.html": [
    "Shop PC Parts & Peripherals | ByteHub",
    "Browse processors, graphics cards, memory and peripherals. Filter by brand, price and stock to find the right hardware.",
  ],
  "builder.html": [
    "PC Builder & Compatibility Checker | ByteHub",
    "Select components, check compatibility and estimate your PC build cost in Sri Lankan rupees.",
  ],
  "faq.html": [
    "Frequently Asked Questions | ByteHub",
    "Search for answers about choosing PC components, using the store and tracking orders.",
  ],
  "contact.html": [
    "Contact Support | ByteHub",
    "Contact ByteHub for help with product choices, order tracking and other store questions.",
  ],
  "privacy.html": [
    "Privacy Policy | ByteHub",
    "Read how ByteHub collects, uses and protects customer information.",
  ],
  "terms.html": [
    "Terms and Conditions | ByteHub",
    "Review the terms for using ByteHub and ordering PC hardware.",
  ],
};
export function siteOrigin(value) {
  if (!value?.trim()) return "";
  const u = new URL(value);
  if (
    u.protocol !== "https:" ||
    u.origin + "/" !== u.href ||
    u.username ||
    u.password
  )
    throw Error("SITE_URL must be an HTTPS origin without a subpath.");
  return u.origin;
}
const pathFor = (file) => (file === "index.html" ? "/" : "/" + file);
export function sitemap(origin, ids = []) {
  const paths = [
    ...Object.keys(pages).map(pathFor),
    ...new Set(
      ids.map((id) => "/product-detail.html?id=" + encodeURIComponent(id)),
    ),
  ];
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    paths
      .map((path) => "  <url><loc>" + origin + path + "</loc></url>")
      .join("\n") +
    "\n</urlset>\n"
  );
}
export async function productIds({ origin, key }, request = fetch) {
  const ids = [];
  for (;;) {
    const res = await request(
      origin +
        "/rest/v1/products?select=id&order=id.asc&limit=500&offset=" +
        ids.length,
      {
        headers: { apikey: key },
        signal: AbortSignal.timeout(15000),
        redirect: "error",
      },
    );
    if (!res.ok) throw Error("Product sitemap query failed: " + res.status);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw Error("Invalid product list");
    if (!rows.length) return ids;
    for (const { id } of rows) {
      if (
        typeof id !== "string" ||
        !id ||
        ids.length >= 49992 ||
        (ids.length && ids.at(-1) >= id)
      )
        throw Error("Invalid or oversized product sitemap");
      ids.push(id);
    }
  }
}
export function seo(env, api) {
  const origin = siteOrigin(env.SITE_URL);
  return {
    name: "bytehub-seo",
    transformIndexHtml(html, ctx) {
      const file = ctx.filename.split(/[\\/]/).pop();
      const product = file === "product-detail.html";
      const info =
        pages[file] ||
        (product && [
          "PC Hardware Details | ByteHub",
          "View specifications, stock, prices and customer reviews for this component.",
        ]);
      if (!info)
        return [
          {
            tag: "meta",
            attrs: { name: "robots", content: "noindex, nofollow" },
          },
        ];
      const [title, description] = info;
      const tags = [];
      const meta = (name, content) =>
        tags.push({
          tag: "meta",
          attrs: {
            [name.startsWith("og:") ? "property" : "name"]: name,
            content,
          },
        });
      meta("description", description);
      meta("og:title", title);
      meta("og:description", description);
      meta("og:type", product ? "product" : "website");
      meta("og:site_name", "ByteHub");
      meta("twitter:card", "summary_large_image");
      if (origin) {
        meta("og:image", origin + "/image/share.jpg");
        if (!product) {
          const url = origin + pathFor(file);
          meta("og:url", url);
          tags.push({ tag: "link", attrs: { rel: "canonical", href: url } });
        }
      }
      if (file === "index.html" || file === "about.html") {
        for (const [src, media] of [
          ["tower-small", "(max-width: 760px)"],
          ["tower", "(min-width: 761px)"],
        ])
          tags.push({
            tag: "link",
            attrs: {
              rel: "preload",
              as: "image",
              href: "/image/" + src + ".webp",
              media,
              fetchpriority: "high",
            },
          });
      }
      return {
        html: html.replace(
          /<title>.*?<\/title>/,
          "<title>" + title.replaceAll("&", "&amp;") + "</title>",
        ),
        tags: tags.map((tag) => ({ ...tag, injectTo: "head" })),
      };
    },
    async generateBundle() {
      const emit = (fileName, source) =>
        this.emitFile({ type: "asset", fileName, source });
      emit(
        "robots.txt",
        "User-agent: *\nAllow: /\n" +
          (origin ? "Sitemap: " + origin + "/sitemap.xml\n" : ""),
      );
      if (origin)
        emit(
          "sitemap.xml",
          sitemap(
            origin,
            env.SITEMAP_PRODUCTS === "true" ? await productIds(api) : [],
          ),
        );
    },
  };
}
