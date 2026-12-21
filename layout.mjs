// Both the development server and the production build render the same shell.
import { basename } from "node:path";
const brand =
  '<a class="wordmark" href="index.html"><img src="/byte.svg" alt="">Byte<span>Hub</span></a>';

function storeHeader(page) {
  const html = `<div class="wrap top">${brand}<button type="button" id="explore" aria-label="More navigation" aria-expanded="false" aria-controls="siteLinks"><i class="fa fa-bars"></i></button>
 <form id="search-form" class="search-form" role="search">
 <i class="fa fa-search"></i><input id="search-box" aria-label="Search products" type="search" placeholder="Search products…" required><button aria-label="Submit search"><i class="fa fa-arrow-right"></i></button></form>
 <button id="login-btn" aria-label="Account" aria-controls="login-dropdown"><i class="fa fa-user-o"></i><span>Account</span></button>
 <a href="cart.html" aria-label="Cart" id="bag"><i class="fa fa-shopping-cart"></i><span>Cart</span><b id="count">0</b></a>
 <div class="login-dropdown" id="login-dropdown">
 <div id="auth-guest"><h3>Sign in</h3><form id="login-form">
 <input type="email" autocomplete="email" aria-label="Email" class="box" id="login-email" placeholder="Email address" required>
 <input type="password" autocomplete="current-password" aria-label="Password" class="box" id="login-password" placeholder="Password" required>
 <button class="btn btn-primary">Sign in</button><p><a href="forgot-password.html">Forgot password?</a> · <a href="login.html">Sign-in page</a></p><p>New here? <a href="register.html">Create an account</a></p></form></div>
 <div id="auth-user" style="display:none"><h3 id="user-name"></h3><a href="dashboard.html" class="btn">My account</a><a href="orders.html" class="btn">My orders</a><button id="logout-btn" class="btn">Sign out</button></div>
 </div></div>
 <nav class="wrap links" aria-label="Shop" id="siteLinks"><a href="index.html">Home</a><a href="products.html">All products</a><a href="builder.html">PC Builder</a><a href="saved.html" id="savedLink"><i class="fa fa-heart-o"></i> Saved</a><a href="index.html#Categories">Categories</a><a href="index.html#featured">Featured</a><a href="about.html">About</a><a href="contact.html"><i class="fa fa-headphones"></i> Support</a></nav>`;
  return html.replace(/<a href="([^"]+)"/g, (link, href) =>
    href === page ? link + ' aria-current="page"' : link,
  );
}
const footer = `<div class="wrap">${brand}<a href="faq.html">FAQ</a><a href="about.html">About</a><a href="contact.html">Contact</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><span>Sri Lanka · LKR</span></div>`;
function adminNav(page) {
  const list = [
    ["admin.html#overview", "Overview", "th-large", "dashLink"],
    ["admin.html#inventory", "Inventory", "cubes", "stockLink"],
    ["admin-orders.html", "Orders", "truck"],
    ["admin-products.html", "Products", "shopping-bag"],
    ["admin-categories.html", "Categories", "tags"],
    ["admin-users.html", "Users", "users"],
    ["admin-faqs.html", "FAQs", "question-circle"],
  ];
  return `<a class="brand" href="admin.html"><img src="/byte.svg" alt="">Byte<span>Hub</span></a>
<nav aria-label="Administration">${list.map(([href, label, icon, id]) => `<a href="${href}" ${id ? 'id="' + id + '"' : ""} ${page === href ? 'class="active" aria-current="page"' : ""}><i class="fa fa-${icon}"></i>${label}${id === "stockLink" ? '<b id="badge"></b>' : ""}</a>`).join("")}</nav>
<button id="logout"><i class="fa fa-sign-out"></i>Sign out</button>`;
}
export function initialLayout() {
  return {
    name: "bytehub-initial-layout",
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        const page = basename(ctx.filename);
        const shop = html.includes('<header id="mast"></header>');
        const styles = [
          "fonts",
          "feedback",
          ...(shop ? ["shopping", "catalog", "site"] : ["operations"]),
        ];
        const links = styles
          .map((name) => `<link rel="stylesheet" href="/css/${name}.css">`)
          .join("\n");
        const fonts = [400, 600, 700]
          .map(
            (weight) =>
              `<link rel="preload" as="font" type="font/woff2" crossorigin href="/node_modules/@fontsource/poppins/files/poppins-latin-${weight}-normal.woff2">`,
          )
          .join("\n");
        html = html.replace("</head>", fonts + "\n" + links + "\n</head>");
        if (!shop)
          return html.replace(
            "<aside></aside>",
            () => "<aside>" + adminNav(page) + "</aside>",
          );
        return html
          .replace(
            '<header id="mast"></header>',
            () => '<header id="mast">' + storeHeader(page) + "</header>",
          )
          .replace(
            '<footer id="foot"></footer>',
            () => '<footer id="foot">' + footer + "</footer>",
          );
      },
    },
  };
}
