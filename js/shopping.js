import { supabase } from "./client";
import { attributes } from "./details";

import "../css/shopping.css";

const $ = (id) => document.getElementById(id);
function el(tag, value = "", cls = "") {
  const n = document.createElement(tag);
  n.textContent = value;
  n.className = cls;
  return n;
}
function action(label, fn) {
  const b = el("button", label);
  b.type = "button";
  b.onclick = fn;
  return b;
}
let user,
  wish = [],
  comp = [],
  recent = [],
  art,
  cards,
  add,
  ready,
  failed = false,
  seq = 0;
const guestKey = "bytehub.guest.wishlist";
const key = (k) => "bytehub." + (user?.id || "guest") + "." + k;
function read(k) {
  try {
    const v = JSON.parse(localStorage.getItem(k) || "[]");
    return Array.isArray(v)
      ? [
          ...new Set(
            v.filter(
              (x) => typeof x === "string" && /^[a-f0-9-]{36}$/i.test(x),
            ),
          ),
        ]
      : [];
  } catch {
    return [];
  }
}
function write(k, values) {
  localStorage.setItem(k, JSON.stringify(values));
  return values;
}
const view = () =>
  ["#compare", "#recent"].includes(location.hash)
    ? location.hash.slice(1)
    : "wishlist";
const msg = (t) => window.showAlert(t, "error");
async function loadWish() {
  if (!user) return read(guestKey);
  const result = [];
  for (;;) {
    const { data, count } = await supabase
      .from("wishlist")
      .select("product_id", { count: "exact" })
      .order("saved_at", { ascending: false })
      .order("product_id")
      .range(result.length, result.length + 199)
      .throwOnError();
    result.push(...data.map((r) => r.product_id));
    if (!data.length || !count || result.length >= count) return result;
  }
}
export function setupShopping(account, artwork, render, addToCart) {
  user = account;
  art = artwork;
  cards = render;
  add = addToCart;
  comp = read(key("compare")).slice(0, 4);
  recent = read(key("recent")).slice(0, 12);
  ready = loadWish()
    .then((ids) => (wish = ids))
    .catch(() => (failed = true));
  if ($("savedPage")) {
    window.addEventListener("hashchange", draw);
    draw();
  }
}
function tools(p, root) {
  const save = action("", async () => {
    save.disabled = true;
    try {
      const has = wish.includes(p.id);
      if (user) {
        const table = supabase.from("wishlist");
        await (
          has
            ? table.delete().eq("product_id", p.id)
            : table.insert({ product_id: p.id })
        ).throwOnError();
      }
      const ids = has ? wish.filter((id) => id !== p.id) : [p.id, ...wish];
      wish = user ? ids : write(guestKey, ids);
      update();
      if ($("savedPage") && view() === "wishlist") draw();
    } catch {
      msg("Could not save this change. Refresh and try again.");
    } finally {
      save.disabled = false;
    }
  });
  const compare = action("", () => {
    if (!comp.includes(p.id) && comp.length >= 4)
      return msg("Compare up to four products. Remove one first.");
    try {
      comp = write(
        key("compare"),
        comp.includes(p.id)
          ? comp.filter((id) => id !== p.id)
          : [...comp, p.id],
      );
      update();
      if ($("savedPage")) draw();
    } catch {
      msg("Browser storage is unavailable.");
    }
  });
  function update() {
    const saved = wish.includes(p.id),
      selected = comp.includes(p.id);
    save.textContent = saved ? "Saved" : "Save";
    save.prepend(el("i", "", "fa fa-heart" + (saved ? "" : "-o")));
    save.setAttribute("aria-pressed", String(saved));
    compare.textContent = selected ? "Added" : "Compare";
    compare.prepend(
      el("i", "", "fa fa-" + (selected ? "check" : "balance-scale")),
    );
    compare.setAttribute("aria-pressed", String(selected));
    for (const b of [save, compare])
      b.setAttribute("aria-label", b.textContent + " " + p.name);
    tray();
  }
  root.classList.add("pickActions");
  root.append(save, compare);
  save.disabled = true;
  update();
  ready.then(() => {
    update();
    save.disabled = failed;
    if (failed) save.textContent = "Unavailable";
  });
}
function tray() {
  let node = $("compareTray");
  if (!comp.length || ($("savedPage") && view() === "compare")) {
    node?.remove();
    return;
  }
  if (!node) {
    node = el("a");
    node.id = "compareTray";
    node.href = "saved.html#compare";
    document.body.append(node);
  }
  node.textContent = "Compare (" + comp.length + ") →";
}
async function ratings(rows) {
  if (!rows.length) return {};
  const { data } = await supabase.rpc("product_ratings", {
    items: rows.map((p) => p.id),
  });
  return data || {};
}
export async function decorate(grid, rows) {
  const targets = Array.from(grid.children).map((card, i) => {
    const rating = el("div", "", "miniRating");
    card.querySelector("h3").after(rating);
    const bar = el("div");
    card.append(bar);
    tools(rows[i], bar);
    return rating;
  });
  const scores = await ratings(rows);
  rows.forEach((p, i) => {
    const stat = scores[p.id];
    targets[i].textContent = stat
      ? "★ " + Number(stat.score).toFixed(1) + " (" + stat.count + ")"
      : "";
  });
}
export function visit(p) {
  if (!$("pickTools")) return;
  try {
    recent = write(
      key("recent"),
      [p.id, ...recent.filter((id) => id !== p.id)].slice(0, 12),
    );
  } catch {}
  tools(p, $("pickTools"));
  import("./reviews")
    .then(({ reviews }) => reviews(p.id, !!user))
    .catch(() => {
      $("reviews").textContent =
        "Reviews are unavailable. Reload to try again.";
    });
}
async function lookup(ids) {
  const rows = [];
  for (let i = 0; i < ids.length; i += 40) {
    const { data } = await supabase
      .from("products")
      .select("*,categories(name)")
      .in("id", ids.slice(i, i + 40))
      .throwOnError();
    rows.push(...data);
  }
  const map = new Map(rows.map((p) => [p.id, p]));
  return ids.map((id) => map.get(id)).filter(Boolean);
}
async function importGuest(b) {
  b.disabled = true;
  try {
    const rows = await lookup(
      read(guestKey).filter((id) => !wish.includes(id)),
    );
    if (rows.length)
      await supabase
        .from("wishlist")
        .insert(rows.map((p) => ({ product_id: p.id })))
        .throwOnError();
    wish = await loadWish();
    write(guestKey, []);
    draw();
  } catch {
    b.disabled = false;
    msg("Import failed. Refresh before trying again.");
  }
}
async function draw() {
  const id = ++seq,
    tab = view(),
    info = $("listInfo"),
    host = $("savedResults");
  for (const link of $("savedTabs").children)
    if (link.hash === "#" + tab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  tray();
  info.replaceChildren();
  host.textContent = "Loading products…";
  await ready;
  if (seq !== id) return;
  try {
    const ids = tab === "recent" ? recent : tab === "compare" ? comp : wish;
    if (tab === "wishlist" && failed) throw Error();
    const rows = await lookup(ids);
    const scores = tab === "compare" ? await ratings(rows) : {};
    if (seq !== id) return;
    const valid = rows.map((r) => r.id);
    if (valid.length !== ids.length) {
      if (tab === "compare") comp = write(key(tab), valid);
      if (tab === "recent") recent = write(key(tab), valid);
      if (tab === "wishlist" && !user) wish = write(guestKey, valid);
    }
    tray();
    info.append(
      el(
        "p",
        tab === "recent"
          ? "Your last 12 products on this browser."
          : tab === "compare"
            ? "Compare up to four options. A dash means no value is listed."
            : user
              ? "Your wishlist is synced to your account."
              : "Saved in this browser. Sign in to import your wishlist.",
      ),
    );
    if (tab === "wishlist" && user && read(guestKey).length)
      info.append(
        action("Import guest wishlist", (e) => importGuest(e.currentTarget)),
      );
    if (tab !== "wishlist" && rows.length)
      info.append(
        action(tab === "recent" ? "Clear history" : "Clear comparison", () => {
          try {
            write(key(tab), []);
            if (tab === "recent") recent = [];
            else comp = [];
            draw();
          } catch {
            msg("Could not clear these items.");
          }
        }),
      );
    host.replaceChildren();
    if (!rows.length) {
      const box = el("div", "", "emptySaved"),
        link = el("a", "Browse products →");
      link.href = "products.html";
      box.append(
        el(
          "h2",
          tab === "wishlist"
            ? "Save your favourite products"
            : tab === "compare"
              ? "Select Compare on a product"
              : "No recent views",
        ),
        link,
      );
      host.append(box);
    } else if (tab === "compare") comparison(rows, host, scores);
    else {
      const grid = el("div", "", "tiles");
      host.append(grid);
      cards(grid, rows, add);
    }
  } catch {
    if (seq === id)
      host.replaceChildren(
        "Unable to load saved items. ",
        action("Retry", () => location.reload()),
      );
  }
}
function comparison(rows, host, scores) {
  const wrap = el("div", "", "matrix"),
    table = el("table");
  wrap.tabIndex = 0;
  wrap.setAttribute("aria-label", "Product comparison");
  const head = el("tr");
  head.append(el("th", "Product"));
  const specs = rows.map((p) => attributes(p));
  for (const p of rows) {
    const th = el("th"),
      a = el("a", p.name);
    a.href = "product-detail.html?id=" + encodeURIComponent(p.id);
    a.prepend(art(p.image_url, p.name));
    const remove = action("Remove", () => {
      try {
        comp = write(
          key("compare"),
          comp.filter((v) => v !== p.id),
        );
        draw();
      } catch {
        msg("Could not remove this product.");
      }
    });
    th.append(a, remove);
    head.append(th);
  }
  table.append(head);
  function line(label, values) {
    const tr = el("tr");
    tr.append(el("th", label));
    for (const value of values) {
      const td = el("td");
      td.append(value ?? "—");
      tr.append(td);
    }
    table.append(tr);
  }
  line(
    "Price",
    rows.map((p) => "Rs. " + Number(p.price).toLocaleString("en-LK")),
  );
  line(
    "Availability",
    rows.map((p) =>
      p.stock_quantity ? p.stock_quantity + " in stock" : "Sold out",
    ),
  );
  line(
    "Rating",
    rows.map((p) =>
      scores[p.id]
        ? "★ " + scores[p.id].score + " (" + scores[p.id].count + ")"
        : "—",
    ),
  );
  line(
    "Brand",
    rows.map((p) => p.brand),
  );
  line(
    "Category",
    rows.map((p) => p.categories?.name),
  );
  for (const name of new Set(specs.flatMap((s) => [...s.keys()])))
    line(
      name,
      specs.map((s) => s.get(name)),
    );
  line(
    "Cart",
    rows.map((p) => {
      const b = action("Add to cart", () => add(p.id));
      b.disabled = !p.stock_quantity;
      return b;
    }),
  );
  wrap.append(table);
  host.append(wrap);
}
