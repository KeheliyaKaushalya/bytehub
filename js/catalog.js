import { supabase } from "./client";
import "../css/catalog.css";
const el = (id) => document.getElementById(id);
const money = (n) => "Rs. " + Number(n).toLocaleString("en-US");
const element = (tag, text = "") => {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
};
const request = (params, signal) =>
  supabase.rpc("search_catalog", params).abortSignal(signal);

export function suggest(artwork) {
  const input = el("search-box"),
    box = element("div");
  box.id = "suggestions";
  box.hidden = true;
  box.role = "listbox";
  box.setAttribute("aria-label", "Matching products");
  input.parentElement.append(box);
  input.maxLength = 100;
  input.autocomplete = "off";
  input.role = "combobox";
  input.setAttribute("aria-controls", box.id);
  input.setAttribute("aria-autocomplete", "list");
  let timer,
    controller,
    index = -1;
  function hide() {
    clearTimeout(timer);
    controller?.abort();
    box.hidden = true;
    index = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  hide();
  input.addEventListener("input", () => {
    hide();
    const q = input.value.trim();
    if (q.length < 2) return;
    timer = setTimeout(async () => {
      controller = new AbortController();
      const signal = controller.signal;
      const { data, error } = await request({ q, suggestions: true }, signal);
      if (
        signal.aborted ||
        error ||
        !data?.items?.length ||
        document.activeElement !== input
      )
        return;
      box.replaceChildren();
      for (const p of data.items) {
        const row = element("a");
        row.id = "suggestion-" + box.children.length;
        row.role = "option";
        row.tabIndex = -1;
        row.href = "product-detail.html?id=" + encodeURIComponent(p.id);
        row.append(
          artwork(p.image_url, p.name),
          element("strong", p.name),
          element("small", p.stock_quantity ? money(p.price) : "Sold out"),
        );
        box.append(row);
      }
      box.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }, 240);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hide();
    if (box.hidden || e.isComposing) return;
    const rows = [...box.children];
    if (e.key === "Enter" && index >= 0) {
      e.preventDefault();
      rows[index].click();
      return;
    }
    if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    index =
      e.key === "ArrowDown"
        ? (index + 1) % rows.length
        : index <= 0
          ? rows.length - 1
          : index - 1;
    rows.forEach((n, i) =>
      n.setAttribute("aria-selected", String(i === index)),
    );
    input.setAttribute("aria-activedescendant", rows[index].id);
    rows[index].scrollIntoView({ block: "nearest" });
  });
  document.addEventListener("pointerdown", (e) => {
    if (!input.parentElement.contains(e.target)) hide();
  });
  input.addEventListener("blur", () =>
    setTimeout(() => {
      if (!box.contains(document.activeElement)) hide();
    }, 150),
  );
}

const validId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
function state() {
  const p = new URLSearchParams(location.search);
  const price = (k) => {
    const v = p.get(k);
    return /^\d{1,10}(\.\d{1,2})?$/.test(v) ? Number(v) : null;
  };
  return {
    q: (p.get("search") || "").trim().slice(0, 100),
    category_ids: [
      ...new Set(
        p
          .getAll("category")
          .filter((x) => validId.test(x))
          .map((x) => x.toLowerCase()),
      ),
    ],
    makers: [
      ...new Set(
        p
          .getAll("brand")
          .filter(Boolean)
          .map((x) => x.toLowerCase()),
      ),
    ],
    available: p.has("stock"),
    picks: p.has("featured"),
    min_price: price("min"),
    max_price: price("max"),
    ordering: ["low", "high", "name", "new"].includes(p.get("sort"))
      ? p.get("sort")
      : "featured",
    page_no: Math.min(
      2147483647,
      Math.max(1, Math.trunc(Number(p.get("page")) || 1)),
    ),
  };
}
export function browse(draw) {
  const form = el("refine"),
    grid = el("products-grid"),
    pages = el("pages"),
    chips = el("chips"),
    status = el("matches");
  let controller, metadata;
  function setOpen(open) {
    form.classList.toggle("expanded", open);
    el("toggle-filters").setAttribute("aria-expanded", String(open));
  }
  el("toggle-filters").onclick = () =>
    setOpen(!form.classList.contains("expanded"));
  el("finish").onclick = () => {
    setOpen(false);
    el("toggle-filters").focus();
    chips.scrollIntoView();
  };
  function navigate(update, scroll = false, replace = false) {
    const p = new URLSearchParams(location.search);
    p.delete("page");
    update(p);
    history[replace ? "replaceState" : "pushState"](
      null,
      "",
      location.pathname + (p.size ? "?" + p : ""),
    );
    load();
    if (scroll) {
      setOpen(false);
      document
        .querySelector(".catalog-head")
        .scrollIntoView({ block: "start" });
    }
  }
  function change(key, value) {
    navigate((p) => {
      p.delete(key);
      if (value) p.set(key, value);
    });
  }
  el("clear").onclick = () => {
    el("brand-search").value = "";
    navigate((p) => [...p.keys()].forEach((k) => p.delete(k)));
  };
  el("sort").onchange = (e) => change("sort", e.target.value);
  form.onchange = (e) => {
    const input = e.target;
    if (input.type !== "checkbox") return;
    navigate((p) => {
      if (input.checked) p.append(input.name, input.value);
      else p.delete(input.name, input.value);
    });
  };
  const low = el("min"),
    high = el("max");
  low.oninput = high.oninput = () => high.setCustomValidity("");
  form.onsubmit = (e) => {
    e.preventDefault();
    if (low.value && high.value && +low.value > +high.value) {
      high.setCustomValidity("Maximum must be at least the minimum price.");
      high.reportValidity();
      return;
    }
    navigate((p) => {
      for (const input of [low, high])
        input.value
          ? p.set(input.name, String(+input.value))
          : p.delete(input.name);
    });
  };
  el("brand-search").onkeydown = (e) => {
    if (e.key === "Enter") e.preventDefault();
  };
  function filterBrands() {
    const term = el("brand-search").value.trim().toLowerCase();
    const list = el("brand-list");
    for (const label of list.querySelectorAll("label"))
      label.hidden = !label.textContent.toLowerCase().includes(term);
    list.querySelector("small").hidden = !!list.querySelector(
      "label:not([hidden])",
    );
  }
  el("brand-search").oninput = filterBrands;
  function options(data) {
    const key = JSON.stringify([data.categories, data.brands]);
    if (key === metadata) return;
    metadata = key;
    function option(name, value, text) {
      const label = element("label"),
        check = element("input");
      check.type = "checkbox";
      check.name = name;
      check.value = value;
      label.append(check, text);
      return label;
    }
    el("categories-list").replaceChildren(
      ...data.categories.map((c) => option("category", c.id, c.name)),
    );
    el("brand-list").replaceChildren(
      ...data.brands.map((b) => option("brand", b.toLowerCase(), b)),
      element("small", "No matching brands"),
    );
    filterBrands();
  }
  function sync(s) {
    el("search-box").value = s.q;
    el("available").checked = s.available;
    el("picks").checked = s.picks;
    el("sort").value = s.ordering;
    low.value = s.min_price ?? "";
    high.value = s.max_price ?? "";
    high.setCustomValidity("");
    for (const input of form.querySelectorAll(
      "input[name=category],input[name=brand]",
    ))
      input.checked = (
        input.name === "category" ? s.category_ids : s.makers
      ).includes(input.value);
  }
  function chip(key, label, value) {
    const button = element("button", label + " ×");
    button.setAttribute("aria-label", "Remove " + label);
    button.onclick = () =>
      navigate((p) => {
        if (!value) p.delete(key);
        else {
          const rest = p.getAll(key).filter((x) => x.toLowerCase() !== value);
          p.delete(key);
          rest.forEach((x) => p.append(key, x));
        }
      });
    chips.append(button);
  }
  function describe(s, data) {
    const category = (id) =>
      data.categories.find((c) => c.id === id)?.name || "Unavailable category";
    const title = s.q
      ? "Results for “" + s.q + "”"
      : s.category_ids.length === 1
        ? category(s.category_ids[0])
        : "All products";
    el("catalog-title").textContent = title;
    document.title = title + " · ByteHub";
    chips.replaceChildren();
    if (s.q) chip("search", s.q);
    s.category_ids.forEach((id) => chip("category", category(id), id));
    s.makers.forEach((b) =>
      chip("brand", data.brands.find((v) => v.toLowerCase() === b) || b, b),
    );
    if (s.available) chip("stock", "In stock");
    if (s.picks) chip("featured", "Featured");
    if (s.min_price !== null) chip("min", "From " + money(s.min_price));
    if (s.max_price !== null) chip("max", "Up to " + money(s.max_price));
  }
  function paginate(now, last) {
    pages.replaceChildren();
    if (last < 2) return;
    function page(n, label = String(n)) {
      const b = element("button", label);
      b.disabled = n < 1 || n > last || n === now;
      if (n === now) b.setAttribute("aria-current", "page");
      b.onclick = () =>
        navigate((p) => {
          if (n !== 1) p.set("page", String(n));
        }, true);
      pages.append(b);
    }
    page(now - 1, "Previous");
    for (
      let i = Math.max(1, Math.min(now - 1, last - 2));
      i <= Math.min(last, Math.max(3, now + 1));
      i++
    )
      page(i);
    page(now + 1, "Next");
  }
  async function load() {
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal,
      s = state();
    sync(s);
    status.textContent = "Loading products…";
    grid.setAttribute("aria-busy", "true");
    grid.inert = true;
    const { data, error } = await request(s, signal);
    if (signal.aborted) return;
    grid.removeAttribute("aria-busy");
    grid.inert = false;
    if (error || !data?.items) {
      grid.replaceChildren();
      pages.replaceChildren();
      const retry = element("button", "Retry");
      retry.onclick = load;
      status.replaceChildren(
        error?.code === "PGRST202"
          ? "Catalog setup incomplete. Run migration 003. "
          : "Could not load products. ",
        retry,
      );
      return;
    }
    const last = Math.max(1, Math.ceil(data.total / 12));
    if (s.page_no > last) {
      navigate(
        (p) => {
          if (last > 1) p.set("page", String(last));
        },
        false,
        true,
      );
      return;
    }
    options(data);
    sync(s);
    describe(s, data);
    const start = (s.page_no - 1) * 12;
    status.textContent = data.total
      ? "Showing " +
        (start + 1) +
        "–" +
        (start + data.items.length) +
        " of " +
        data.total +
        " products"
      : "No matching products";
    draw(grid, data.items);
    if (!data.total) {
      const blank = element("div");
      blank.className = "blank";
      const clear = element("button", "Clear all filters");
      clear.onclick = () => el("clear").click();
      blank.append(
        element("h2", "No products found"),
        element("p", "Try a shorter search or widen the price range."),
        clear,
      );
      grid.replaceChildren(blank);
    }
    paginate(s.page_no, last);
  }
  window.addEventListener("popstate", load);
  load();
}
