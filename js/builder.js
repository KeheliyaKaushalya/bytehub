import { approve } from "./feedback";
import { supabase } from "./client";
import { slots, inspect } from "./parts";
const $ = (id) => document.getElementById(id);
const money = (n) =>
  "Rs. " + Number(n).toLocaleString("en-LK", { maximumFractionDigits: 2 });
const keys = Object.keys(slots);
const key = "bytehub.parts.v1";
function node(tag, text = "", cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
}
async function products() {
  const rows = [];
  for (let start = 0; ; start += 200) {
    const { data, count } = await supabase
      .from("products")
      .select(
        "id,name,price,stock_quantity,image_url,builder_slot,builder_specs,description",
        { count: "exact" },
      )
      .not("builder_slot", "is", null)
      .order("id")
      .range(start, start + 199)
      .throwOnError();
    rows.push(...data);
    if (!data.length || rows.length >= count) return rows;
  }
}
export async function mountBuilder(artwork, transfer) {
  let rows,
    build = {},
    active = "cpu",
    saving = false;
  try {
    rows = await products();
  } catch {
    $("loading").textContent =
      "Could not load parts. Check your connection and the PC builder migration. ";
    const retry = node("button", "Try again");
    retry.onclick = () => location.reload();
    $("loading").append(retry);
    return;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    for (const part of keys) {
      const p = rows.find(
        (x) => x.builder_slot === part && saved?.[part] === x.id,
      );
      if (p) build[part] = p;
      else if (saved?.[part])
        $("loading").textContent =
          "A saved component is no longer listed and was removed.";
    }
  } catch {}
  $("loading").hidden = $("loading").textContent.startsWith("Loading");
  $("workbench").hidden = false;
  function select(part, focus = false) {
    active = part;
    $("find").value = "";
    draw();
    if (matchMedia("(max-width: 800px)").matches) {
      const row = $("choices").querySelector(".current");
      $("choices").scrollLeft =
        row.getBoundingClientRect().left -
        $("choices").getBoundingClientRect().left;
    }
    if (focus) {
      $("partTitle").tabIndex = -1;
      $("partTitle").focus({ preventScroll: true });
      if (matchMedia("(max-width: 800px)").matches)
        $("partTitle").scrollIntoView({ block: "start" });
    }
  }
  function draw() {
    const chosen = Object.values(build),
      issues = inspect(build);
    const core = chosen.length - Number(!!build.cooler);
    $("progress").textContent = core + " / 7 core parts";
    document.querySelector("#builder progress").value = core;
    $("sum").textContent = money(
      chosen.reduce((a, b) => a + Math.round(b.price * 100), 0) / 100,
    );
    $("clearBuild").hidden = !chosen.length;
    $("transfer").disabled =
      !chosen.length ||
      issues.some((i) => i.conflict) ||
      chosen.some((x) => !x.stock_quantity);
    $("cartError").textContent = "";
    $("choices").replaceChildren();
    for (const part of keys) {
      const [title, icon] = slots[part],
        p = build[part];
      const row = node("div", "", part === active ? "current" : "");
      const btn = node("button");
      btn.setAttribute("aria-pressed", String(part === active));
      const desc = node("span");
      desc.append(
        node("small", title + (part === "cooler" ? " · Optional" : "")),
        node("b", p?.name || "Choose " + title.toLowerCase()),
      );
      btn.append(node("i", "", "fa fa-" + icon), desc);
      if (p) btn.append(node("span", money(p.price), "cost"));
      else btn.append(node("i", "", "fa fa-plus"));
      btn.onclick = () => select(part, true);
      row.append(btn);
      if (p) {
        const remove = node("button", "×", "remove");
        remove.setAttribute("aria-label", "Remove " + title);
        remove.onclick = () => {
          delete build[part];
          select(part);
        };
        row.append(remove);
      }
      $("choices").append(row);
    }
    const report = $("report");
    report.replaceChildren();
    const problems = issues.filter((x) => x.conflict);
    for (const p of chosen.filter((x) => !x.stock_quantity))
      report.append(node("div", p.name + " is out of stock.", "bad"));
    if (!chosen.length)
      report.append(
        node("div", "Choose a processor to begin, or start with any part."),
      );
    else if (!problems.length)
      report.append(
        node(
          "div",
          core === 7
            ? "No conflicts found in available specifications."
            : "Partial build · " +
                (7 - core) +
                " core parts left. You can buy individual parts.",
          "good",
        ),
      );
    for (const issue of [...problems, ...issues.filter((i) => !i.conflict)])
      report.append(
        node("div", issue.message, issue.conflict ? "bad" : "warn"),
      );
    if (core === 7 && !build.cooler)
      report.append(
        node("div", "Check whether your CPU includes a cooler.", "warn"),
      );
    try {
      localStorage.setItem(
        key,
        JSON.stringify(
          Object.fromEntries(chosen.map((p) => [p.builder_slot, p.id])),
        ),
      );
      $("saved").textContent =
        "Build saved in this browser. Prices and stock are checked again at checkout.";
    } catch {
      $("saved").textContent =
        "Browser storage unavailable. This build may be lost on refresh.";
    }
    renderOptions();
  }
  function renderOptions() {
    $("partTitle").textContent = slots[active][0];
    const area = $("options");
    area.replaceChildren();
    const term = $("find").value.trim().toLowerCase();
    const sort = $("sort").value;
    const options = rows.filter(
      (p) =>
        p.builder_slot === active &&
        [p.name, p.description, ...Object.values(p.builder_specs)]
          .join(" ")
          .toLowerCase()
          .includes(term),
    );
    options.sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : (a.price - b.price) * (sort === "high" ? -1 : 1),
    );
    for (const p of options) {
      const issues = inspect({ ...build, [active]: p }).filter((i) =>
        i.pair.includes(active),
      );
      const conflict = issues.find((i) => i.conflict);
      if (conflict && $("filter").checked) continue;
      const selected = p.id === build[active]?.id;
      const card = node("article", "", selected ? "selected" : "");
      const picture = node("div", "", "visual");
      picture.append(artwork(p.image_url, p.name));
      const info = node("div", "", "info");
      const link = node("a", p.name);
      link.href = "product-detail.html?id=" + encodeURIComponent(p.id);
      info.append(link, node("p", p.description || ""));
      const status = conflict
        ? conflict.message
        : issues.length
          ? "Check specifications"
          : p.stock_quantity + " in stock";
      info.append(
        node(
          "small",
          p.stock_quantity ? status : "Out of stock",
          conflict || !p.stock_quantity
            ? "bad"
            : issues.length
              ? "warn"
              : "good",
        ),
      );
      const action = node("div", "", "action");
      const pick = node(
        "button",
        selected ? "Selected" : build[active] ? "Replace" : "Select",
        "primary",
      );
      pick.disabled = !!conflict || !p.stock_quantity || selected;
      pick.setAttribute("aria-label", pick.textContent + " " + p.name);
      pick.onclick = () => {
        build[active] = p;
        const next = keys.find((k) => !build[k] && k !== "cooler");
        select(next || active, true);
        if (!next && matchMedia("(max-width: 800px)").matches)
          $("report").scrollIntoView({ block: "center" });
      };
      action.append(node("strong", money(p.price)), pick);
      card.append(picture, info, action);
      area.append(card);
    }
    if (!area.childElementCount)
      area.append(
        node(
          "p",
          "No matching parts. Clear your search, show conflicts or try another component.",
        ),
      );
  }
  $("find").oninput = $("filter").onchange = $("sort").onchange = renderOptions;
  $("clearBuild").onclick = async () => {
    if (
      await approve(
        "Remove all selected components from this build?",
        "Clear build",
        "Start over?",
      )
    ) {
      build = {};
      select("cpu");
    }
  };
  $("transfer").onclick = async () => {
    if (saving) return;
    saving = true;
    $("workbench").inert = true;
    $("clearBuild").disabled = true;
    try {
      const current = await products();
      const fresh = Object.values(build).map((p) => {
        const q = current.find((x) => x.id === p.id);
        if (
          !q?.stock_quantity ||
          q.price !== p.price ||
          q.builder_slot !== p.builder_slot ||
          JSON.stringify(q.builder_specs) !== JSON.stringify(p.builder_specs)
        )
          throw Error();
        return q;
      });
      await transfer(fresh);
    } catch {
      $("cartError").textContent =
        "Could not confirm the addition. Check your cart, then reload for current prices and stock.";
      saving = false;
      $("workbench").inert = false;
      $("clearBuild").disabled = false;
    }
  };
  select(keys.find((k) => !build[k]) || "cpu");
}
