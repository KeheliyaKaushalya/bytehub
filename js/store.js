import "../css/site.css";
import { decorate } from "./shopping";
import { browse, suggest } from "./catalog";
import { supabase } from "./client";
const el = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const brand =
  '<a class="wordmark" href="index.html"><img src="/byte.svg" alt="">Byte<span>Hub</span></a>';
export function mountShop() {
  const mast = el("mast");
  if (!mast) return;
  mast.innerHTML = `<div class="wrap top">${brand}<button type="button" id="explore" aria-label="More navigation" aria-expanded="false" aria-controls="siteLinks"><i class="fa fa-bars"></i></button>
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
  el("foot").innerHTML =
    `<div class="wrap">${brand}<a href="faq.html">FAQ</a><a href="about.html">About</a><a href="contact.html">Contact</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><span>Sri Lanka · LKR</span></div>`;
  if (matchMedia("(min-width: 781px)").matches)
    el("search-box").placeholder =
      "Search for components, peripherals and more…";
  el("search-box").value = params.get("search") || "";
  suggest(artwork);
  const current = location.pathname.split("/").pop() || "index.html";
  mast
    .querySelector('a[href="' + current + '"]:not(.wordmark)')
    ?.setAttribute("aria-current", "page");
  const menu = el("explore"),
    links = el("siteLinks");
  const main = document.querySelector("main");
  if (main) {
    main.id ||= "shopContent";
    main.tabIndex = -1;
    const skip = document.createElement("a");
    skip.className = "skipNav";
    skip.href = "#" + main.id;
    skip.textContent = "Skip to content";
    mast.prepend(skip);
  }
  function expand(on) {
    links.classList.toggle("expanded", on);
    menu.setAttribute("aria-expanded", String(on));
    menu.firstChild.className = on ? "fa fa-times" : "fa fa-bars";
  }
  menu.onclick = () => expand(!links.classList.contains("expanded"));
  const dropdown = el("login-dropdown"),
    account = el("login-btn");
  account.setAttribute("aria-expanded", "false");
  new MutationObserver(() =>
    account.setAttribute(
      "aria-expanded",
      String(dropdown.classList.contains("active")),
    ),
  ).observe(dropdown, { attributes: true, attributeFilter: ["class"] });
  const close = () => dropdown.classList.remove("active");
  document.addEventListener("click", (e) => {
    if (!menu.contains(e.target)) expand(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && links.classList.contains("expanded")) {
      expand(false);
      menu.focus();
    }
    if (e.key === "Escape" && dropdown.classList.contains("active"))
      account.focus();
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#login-dropdown,#login-btn,#checkout-btn")) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
}
// The bundled artwork replaces only the original demo icons. Merchant images take priority.
const kinds = [
  "processors",
  "graphics cards",
  "motherboards",
  "memory",
  "ssd storage",
  "power supplies",
  "pc cases",
  "cpu cooling",
  "monitors",
  "keyboards",
  "mice",
  "headsets",
];
export function artwork(url, name, priority = false) {
  const img = document.createElement("img");
  if (url?.startsWith("data:image/svg+xml;base64,")) {
    try {
      const source = atob(url.split(",")[1]);
      const label = source.match(/>([^<>]+)<\/text><\/svg>$/)?.[1];
      const n = source.includes(">BYTEHUB</text>")
        ? kinds.indexOf(label?.toLowerCase())
        : -1;
      if (n >= 0) {
        const art = document.createElement("span");
        art.className = "hardware";
        art.setAttribute("role", "img");
        art.setAttribute("aria-label", label + " illustration");
        art.style.backgroundPosition =
          ((n % 4) * 100) / 3 + "% " + Math.floor(n / 4) * 50 + "%";
        return art;
      }
    } catch {}
  }
  img.alt = name;
  img.loading = priority ? "eager" : "lazy";
  img.decoding = "async";
  if (priority) img.fetchPriority = "high";
  img.onerror = () => {
    img.onerror = null;
    img.src = "/byte.svg";
  };
  img.src = url || "/byte.svg";
  return img;
}
export function cards(node, rows, add) {
  node.replaceChildren();
  if (!rows.length) {
    node.innerHTML =
      '<p class="none">No matching products. <a href="products.html">Browse the full catalog</a></p>';
    return;
  }
  for (const p of rows) {
    const card = document.createElement("article");
    card.className = "product-card";
    card.innerHTML =
      '<a><div class="picture"></div><small></small><h3></h3></a><div class="buy"><div><strong></strong><p></p></div><button aria-label="Add to cart"><i class="fa fa-cart-plus"></i></button></div>';
    const get = (sel) => card.querySelector(sel);
    get("a").href = "product-detail.html?id=" + encodeURIComponent(p.id);
    get(".picture").append(artwork(p.image_url, p.name));
    get("small").textContent = p.categories?.name || "Hardware";
    get("h3").textContent = p.name;
    get("strong").textContent =
      "Rs. " + Number(p.price).toLocaleString("en-US");
    get("p").textContent =
      p.stock_quantity > 0
        ? p.stock_quantity <= 3
          ? "Only " + p.stock_quantity + " left"
          : "In stock"
        : "Out of stock";
    const button = get("button");
    button.disabled = p.stock_quantity < 1;
    button.setAttribute("aria-label", "Add " + p.name + " to cart");
    button.onclick = () => add(p.id);
    node.append(card);
  }
  decorate(node, rows);
}
const categories = () =>
  supabase.from("categories").select("id,name,image_url").order("name");
const products = () =>
  supabase
    .from("products")
    .select("id,name,image_url,stock_quantity,price,categories(name)");
const retry =
  '<p class="none">Could not load the catalog. <a href="">Try again</a></p>';
export async function home(add) {
  const shelf = el("categories-container"),
    featured = el("featured-products");
  const [cats, items] = await Promise.all([
    categories(),
    products().eq("featured", true).limit(8),
  ]);
  if (items.error) featured.innerHTML = retry;
  else cards(featured, items.data, add);
  if (cats.error) {
    shelf.innerHTML = retry;
    return;
  }
  shelf.textContent = cats.data.length ? "" : "No categories yet.";
  for (const c of cats.data) {
    const a = document.createElement("a");
    a.href = "products.html?category=" + encodeURIComponent(c.id);
    a.append(artwork(c.image_url, c.name), c.name);
    shelf.append(a);
  }
  const update = () => {
    el("prev").disabled = shelf.scrollLeft < 2;
    el("next").disabled =
      shelf.scrollLeft + shelf.clientWidth >= shelf.scrollWidth - 2;
  };
  for (const [id, dir] of [
    ["prev", -1],
    ["next", 1],
  ])
    el(id).onclick = () =>
      shelf.scrollBy({ left: dir * shelf.clientWidth, behavior: "smooth" });
  shelf.onscroll = update;
  new ResizeObserver(update).observe(shelf);
  update();
}
export function catalog(add) {
  browse((grid, rows) => cards(grid, rows, add));
}
