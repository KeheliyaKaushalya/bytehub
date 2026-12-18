import { supabase } from "./client";
import "font-awesome/css/font-awesome.min.css";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
const $ = (id) => document.getElementById(id);
const money = (n) =>
  "Rs. " + Number(n).toLocaleString("en-LK", { maximumFractionDigits: 2 });
const date = (v, time = false) =>
  new Date(v).toLocaleString("en-GB", {
    timeZone: "Asia/Colombo",
    day: "numeric",
    month: "short",
    ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
const set = (id, value) => ($(id).textContent = value);
function el(tag, text, cls = "") {
  const x = document.createElement(tag);
  x.textContent = text;
  x.className = cls;
  return x;
}
function row(parent, name, detail, value, status = "", action = null) {
  const wrap = el(action ? "button" : "div", "", "row");
  const left = el("div", "");
  left.append(el("b", name), el("small", detail));
  wrap.append(left, el("span", value, status));
  if (action) wrap.onclick = action;
  $(parent).append(wrap);
}
function plot(series) {
  const peak = Math.max(1, ...series.map((s) => s.amount));
  const graph = $("graph");
  graph.replaceChildren();
  set("values", "");
  const chart = el("div", "", "bars"),
    axis = el("div", "", "axis");
  for (const item of series) {
    const bar = el("span", "");
    bar.title = date(item.day_key) + " · " + money(item.amount);
    bar.style.height = (100 * item.amount) / peak + "%";
    if (item.amount) bar.className = "positive";
    chart.append(bar);
    row("values", date(item.day_key), "", money(item.amount));
  }
  for (let i = 0; i <= (series.length === 7 ? 6 : 4); i++) {
    const index = Math.round(
      ((series.length - 1) * i) / (series.length === 7 ? 6 : 4),
    );
    axis.append(el("span", date(series[index].day_key)));
  }
  graph.append(chart, axis);
  if (!series.some((s) => s.amount))
    graph.append(el("small", "No delivered orders in this period.", "empty"));
  else graph.append(el("small", "Peak " + money(peak), "peak"));
}
function summary(s) {
  set("sales", money(s.total));
  set(
    "delivered",
    s.delivered +
      (s.delivered === 1 ? " delivered order" : " delivered orders"),
  );
  set("pending", s.pending);
  set("orders", s.orders + " orders overall");
  set("lowCount", s.low);
  set("outCount", s.out);
  set("products", s.products + " products overall");
  set("users", s.users + (s.users === 1 ? " user account" : " user accounts"));
  set(
    "average",
    s.delivered
      ? "Average order · " + money(s.total / s.delivered)
      : "Average order · —",
  );
  plot(s.series);
  set("leaders", s.leaders.length ? "" : "No sales yet in this period.");
  set(
    "alertsList",
    s.alerts.length ? "" : "All products are above their reorder points.",
  );
  set("recent", s.recent.length ? "" : "No orders yet.");
  for (const l of s.leaders)
    row("leaders", l.name, l.units + " sold", money(l.amount));
  for (const o of s.recent)
    row(
      "recent",
      "#" + o.id.slice(0, 8).toUpperCase() + " · " + money(o.total_amount),
      date(o.created_at, true),
      o.status,
      "pill " + o.status,
    );
  for (const a of s.alerts)
    row(
      "alertsList",
      a.name,
      "Reorder at " + a.reorder_point,
      a.stock_quantity ? a.stock_quantity + " left" : "Sold out",
      "pill " + (a.stock_quantity ? "low" : "out"),
      () => edit({ ...a, qty: a.stock_quantity, point: a.reorder_point }),
    );
}
let page = 1,
  serial = 0,
  selected,
  timer,
  saving = false;
function inventory(data) {
  const start = (page - 1) * 12;
  set("items", data.items.length ? "" : "No matching products.");
  for (const p of data.items) {
    const level = p.qty === 0 ? "out" : p.qty <= p.point ? "low" : "healthy";
    row(
      "items",
      p.name,
      p.category + " · Reorder at " + p.point,
      p.qty + " in stock  ·  Edit",
      "pill " + level,
      () => edit(p),
    );
  }
  set(
    "range",
    data.items.length
      ? start + 1 + "–" + (start + data.items.length) + " of " + data.total
      : "0 results",
  );
  $("prev").disabled = page === 1;
  $("next").disabled = page * 12 >= data.total;
}
async function load(message = "", refine = false) {
  const req = ++serial;
  clearTimeout(timer);
  const stock = ["#inventory", "#low", "#out", "#alerts"].includes(
    location.hash,
  );
  $("period").hidden = stock;
  if (!stock) $("inventory").hidden = true;
  else $("dashboard").hidden = true;
  $("stockLink").classList.toggle("active", stock);
  $("dashLink").classList.toggle("active", !stock);
  set("title", stock ? "Inventory" : "Overview");
  document.title = $("title").textContent + " | ByteHub Admin";
  set("notice", "Loading store data…");
  try {
    if (!stock || !refine) {
      const { data: s } = await supabase
        .rpc("admin_overview", { days: Number($("period").value) })
        .throwOnError();
      if (req !== serial) return;
      set("badge", s.low + s.out || "");
      if (!stock) summary(s);
    }
    if (stock) {
      const { data } = await supabase
        .rpc("admin_inventory", {
          term: $("term").value,
          bucket: $("bucket").value,
          page_no: page,
        })
        .throwOnError();
      if (req !== serial) return;
      if (!data.items.length && page > 1) {
        page = 1;
        return load(message);
      }
      inventory(data);
    }
    $(stock ? "inventory" : "dashboard").hidden = false;
    set("notice", message);
  } catch {
    if (req === serial) {
      $("dashboard").hidden = $("inventory").hidden = true;
      set("badge", "");
      set(
        "notice",
        "Could not load store data. Check admin access and migration 006, then refresh.",
      );
    }
  }
}
function route() {
  page = 1;
  $("term").value = "";
  $("bucket").value = ["#low", "#out", "#alerts"].includes(location.hash)
    ? location.hash.slice(1)
    : "all";
  load();
}
async function edit(p) {
  selected = p;
  set("editTitle", p.name);
  set("original", "Currently " + p.qty + " in stock");
  $("qty").value = p.qty;
  $("point").value = p.point;
  set("feedback", "");
  set("history", "Loading…");
  $("editor").showModal();
  const { data, error } = await supabase
    .from("stock_history")
    .select("before_qty,after_qty,before_point,after_point,changed_at")
    .eq("product_id", p.id)
    .order("id", { ascending: false })
    .limit(5);
  if (selected !== p) return;
  set(
    "history",
    error ? "History unavailable." : data.length ? "" : "No recorded changes.",
  );
  for (const h of data || []) {
    const info = el("div", "", "row");
    info.append(
      el("small", date(h.changed_at, true)),
      el(
        "span",
        h.before_qty +
          " → " +
          h.after_qty +
          " units" +
          (h.before_point !== h.after_point
            ? " · Point " + h.before_point + " → " + h.after_point
            : ""),
      ),
    );
    $("history").append(info);
  }
}
$("cancel").onclick = () => $("editor").close();
$("editor").oncancel = (e) => {
  if (saving) e.preventDefault();
};
$("adjust").onsubmit = async (e) => {
  e.preventDefault();
  if (saving) return;
  const p = selected;
  saving = $("save").disabled = $("cancel").disabled = true;
  try {
    const { data } = await supabase
      .from("products")
      .update({
        stock_quantity: $("qty").valueAsNumber,
        reorder_point: $("point").valueAsNumber,
      })
      .eq("id", p.id)
      .eq("stock_quantity", p.qty)
      .eq("reorder_point", p.point)
      .select("id")
      .maybeSingle()
      .throwOnError();
    if (!data) {
      set(
        "feedback",
        "Product changed or was removed. Close and refresh before editing.",
      );
      return;
    }
    $("editor").close();
    await load("Saved changes to " + p.name + ".");
  } catch {
    set("feedback", "Could not confirm changes. Refresh to verify stock.");
  } finally {
    saving = $("save").disabled = $("cancel").disabled = false;
  }
};
$("logout").onclick = async () => {
  const { error } = await supabase.auth.signOut();
  if (error) set("notice", "Sign out failed. Try again.");
  else location.replace("index.html");
};
async function start() {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return location.replace("login.html");
    const { data } = await supabase
      .from("user_profiles")
      .select("is_admin")
      .eq("id", session.user.id)
      .single()
      .throwOnError();
    if (!data.is_admin) return location.replace("index.html");
    supabase.auth.onAuthStateChange((_, next) => {
      if (next?.user.id !== session.user.id) location.replace("login.html");
    });
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) location.reload();
    });
    window.onhashchange = route;
    $("reload").onclick = () => load();
    $("period").onchange = () => load();
    $("bucket").onchange = () => {
      page = 1;
      load();
    };
    $("term").oninput = () => {
      clearTimeout(timer);
      page = 1;
      timer = setTimeout(() => load("", true), 300);
    };
    $("prev").onclick = () => {
      page--;
      load();
    };
    $("next").onclick = () => {
      page++;
      load();
    };
    route();
  } catch {
    set("notice", "Cannot verify admin access. Reload to retry.");
  }
}
start();
