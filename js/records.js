import { notice } from "./feedback";
export const el = (tag, label = "", cls = "") => {
  const e = document.createElement(tag);
  e.textContent = label;
  e.className = cls;
  return e;
};
export function button(label, fn, cls = "") {
  const b = el("button", label, cls);
  b.type = "button";
  b.onclick = fn;
  return b;
}
export const date = (v) =>
  new Date(v).toLocaleDateString("en-GB", {
    timeZone: "Asia/Colombo",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function modal(title) {
  const d = el("dialog", "", "recordDialog");
  d.setAttribute("aria-labelledby", "recordTitle");
  const h = el("h2", title);
  h.id = "recordTitle";
  d.append(h);
  document.body.append(d);
  d.onclose = () => d.remove();
  return d;
}
export function records(noun, fetchPage, format, options = []) {
  const root = document.getElementById("recordList"),
    bar = el("div", "", "line filters"),
    search = el("input"),
    filter = el("select"),
    list = el("div"),
    bottom = el("div", "", "line paging"),
    count = el("span");
  search.type = "search";
  search.placeholder = "Search " + noun;
  search.setAttribute("aria-label", search.placeholder);
  bar.append(search);
  if (options.length) {
    filter.setAttribute("aria-label", "Filter " + noun);
    filter.add(new Option("All " + noun, ""));
    for (const option of options)
      filter.add(new Option(option[0].toUpperCase() + option.slice(1), option));
    bar.append(filter);
  }
  let rows = [],
    page = 0,
    seq = 0;
  const back = button("Previous", () => {
      page--;
      draw();
    }),
    next = button("Next", () => {
      page++;
      draw();
    });
  const controls = el("div", "", "actions");
  controls.append(back, next);
  bottom.append(count, controls);
  root.replaceChildren(bar, list, bottom);
  function draw() {
    const q = search.value.trim().toLowerCase();
    const matches = rows.filter(
      (x) =>
        (!filter.value || x.type === filter.value) &&
        x.key.toLowerCase().includes(q),
    );
    page = Math.min(page, Math.max(0, Math.ceil(matches.length / 12) - 1));
    list.replaceChildren();
    for (const x of matches.slice(page * 12, page * 12 + 12))
      list.append(x.render());
    if (!matches.length)
      list.append(
        el(
          "p",
          rows.length
            ? "No matches. Try a different search or filter."
            : "No " + noun + " yet.",
          "blankState",
        ),
      );
    back.disabled = page === 0;
    next.disabled = (page + 1) * 12 >= matches.length;
    bottom.hidden = matches.length === 0;
    count.textContent =
      page * 12 +
      1 +
      "–" +
      Math.min((page + 1) * 12, matches.length) +
      " of " +
      matches.length;
  }
  search.oninput = filter.onchange = () => {
    page = 0;
    draw();
  };
  async function reload() {
    const ticket = ++seq;
    try {
      let items = [];
      for (;;) {
        const { data, count } = await fetchPage(items.length).throwOnError();
        if (ticket !== seq) return;
        items.push(...data);
        if (!data.length || count == null || items.length >= count) break;
      }
      rows = items.map((x) => format(x, reload));
      draw();
    } catch {
      rows = [];
      draw();
      list.replaceChildren(
        el("p", "Could not load " + noun + "."),
        button("Try again", reload),
      );
      notice("Could not refresh " + noun + ".", "error");
    }
  }
  return reload();
}
