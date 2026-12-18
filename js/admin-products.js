import { supabase } from "./client";
import { editSpecs } from "./parts";
import { artwork } from "./store";
import "font-awesome/css/font-awesome.min.css";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
const $ = (id) => document.getElementById(id);
const text = (id, value) => ($(id).textContent = value);
const field = (id) => $(id).value.trim();
const elem = (tag, value = "") => {
  const e = document.createElement(tag);
  e.textContent = value;
  return e;
};
function btn(label, fn) {
  const button = elem("button", label);
  button.type = "button";
  button.onclick = fn;
  return button;
}
let products = [],
  page = 0,
  editing,
  readBuilder,
  photos = [],
  saving = false;
async function fetchRows(table, selection, sort) {
  const rows = [];
  while (true) {
    const { data, count } = await supabase
      .from(table)
      .select(selection, { count: "exact" })
      .order(sort)
      .order("id")
      .range(rows.length, rows.length + 149)
      .throwOnError();
    rows.push(...data);
    if (!data.length || count == null || rows.length >= count) return rows;
  }
}
async function refresh(msg = "") {
  $("list").hidden = true;
  $("add").disabled = true;
  text("message", "Loading products…");
  try {
    const cats = await fetchRows("categories", "id,name", "name");
    products = await fetchRows("products", "*,categories(name)", "name");
    for (const id of ["category", "prod-category"]) {
      const select = $(id),
        prev = select.value;
      select.length = 1;
      for (const c of cats) select.add(new Option(c.name, c.id));
      if (cats.some((c) => c.id === prev)) select.value = prev;
    }
    $("groups").replaceChildren(
      ...[...new Set(products.map((p) => p.variant_group).filter(Boolean))].map(
        (name) => new Option(name, name),
      ),
    );
    $("list").hidden = false;
    $("add").disabled = false;
    text("message", msg);
    render();
  } catch {
    text(
      "message",
      "Could not load products. Check your connection and reload.",
    );
  }
}
function render() {
  const query = field("search").toLowerCase(),
    type = field("type"),
    category = field("category");
  const results = products.filter(
    (p) =>
      [p.name, p.brand, p.sku, p.variant_group, p.variant_label]
        .join(" ")
        .toLowerCase()
        .includes(query) &&
      (!category || category === p.category_id) &&
      (!type ||
        (type === "variants"
          ? p.variant_group
          : type === "out"
            ? !p.stock_quantity
            : p.featured)),
  );
  page = Math.min(page, Math.max(0, Math.ceil(results.length / 10) - 1));
  $("records").replaceChildren();
  for (const p of results.slice(page * 10, page * 10 + 10)) {
    const tr = elem("tr"),
      cell = elem("td"),
      info = elem("div"),
      title = elem("a", p.name);
    title.href = "product-detail.html?id=" + encodeURIComponent(p.id);
    info.append(
      title,
      elem(
        "small",
        [p.sku, p.variant_label, p.featured ? "Featured" : ""]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    const id = elem("div");
    id.className = "identity";
    id.append(artwork(p.image_url, p.name), info);
    cell.append(id);
    const actions = elem("td"),
      buttons = elem("div");
    buttons.className = "actions";
    buttons.append(btn("Edit", () => openForm(p)));
    if (p.variant_group)
      buttons.append(btn("Add variant", () => openForm(p, true)));
    buttons.append(
      btn("Delete", async () => {
        if (
          !confirm("Delete " + p.name + " from the catalog and active carts?")
        )
          return;
        try {
          const { data } = await supabase
            .from("products")
            .delete()
            .eq("id", p.id)
            .eq("product_version", p.product_version)
            .select("id")
            .throwOnError();
          await refresh(
            data.length
              ? "Product deleted."
              : "Product changed. Check the latest version.",
          );
        } catch {
          text(
            "message",
            "Could not delete this product. Reload to check its status.",
          );
        }
      }),
    );
    actions.append(buttons);
    const stock = elem("td"),
      count = elem("span", p.stock_quantity + " units");
    count.className =
      "pill " +
      (!p.stock_quantity
        ? "out"
        : p.stock_quantity <= p.reorder_point
          ? "low"
          : "healthy");
    stock.append(count);
    tr.append(
      cell,
      elem("td", p.categories?.name || "—"),
      elem("td", "Rs. " + Number(p.price).toLocaleString("en-LK")),
      stock,
      actions,
    );
    $("records").append(tr);
  }
  text(
    "range",
    results.length
      ? page * 10 +
          1 +
          "–" +
          Math.min(page * 10 + 10, results.length) +
          " of " +
          results.length
      : "No matching products",
  );
  $("prev").disabled = page === 0;
  $("next").disabled = (page + 1) * 10 >= results.length;
}
function addSpec(k = "", v = "") {
  const row = elem("div");
  for (const [title, value] of [
    ["Specification", k],
    ["Value", v],
  ]) {
    const input = elem("input");
    input.placeholder = title;
    input.setAttribute("aria-label", title);
    input.value = value;
    input.maxLength = title === "Value" ? 200 : 60;
    row.append(input);
  }
  const remove = btn("×", () => row.remove());
  remove.setAttribute("aria-label", "Remove specification");
  row.append(remove);
  $("specs").append(row);
}
function dispose(item) {
  if (item.preview) URL.revokeObjectURL(item.preview);
}
function paint() {
  $("photos").replaceChildren();
  photos.forEach((item, i) => {
    const card = elem("div"),
      menu = elem("div");
    card.append(artwork(item.preview || item.url, "Product image " + (i + 1)));
    menu.append(
      i
        ? btn("Set cover", () => {
            photos.unshift(...photos.splice(i, 1));
            paint();
          })
        : elem("strong", "Cover"),
    );
    const remove = btn("×", () => {
      dispose(item);
      photos.splice(i, 1);
      text("mediaError", "");
      paint();
    });
    remove.setAttribute("aria-label", "Remove image " + (i + 1));
    menu.append(remove);
    card.append(menu);
    $("photos").append(card);
  });
}
function closeForm() {
  photos.forEach(dispose);
  photos = [];
  $("product-form").hidden = true;
  $("list").hidden = false;
  $("add").hidden = false;
  text("title", "Products");
  text("message", "");
  scrollTo(0, 0);
}
function openForm(p = {}, copy = false) {
  editing = copy ? null : p.id ? p : null;
  $("product-form").reset();
  $("list").hidden = $("add").hidden = true;
  $("product-form").hidden = false;
  text(
    "title",
    copy ? "Add variant" : editing ? "Edit product" : "New product",
  );
  text(
    "message",
    copy
      ? "Review the copied specifications and give this option a distinct name."
      : "",
  );
  text("error", "");
  text("mediaError", "");
  for (const [id, value] of Object.entries({
    "prod-name": p.name,
    "prod-brand": p.brand,
    "prod-desc": p.description,
    "prod-category": p.category_id,
    "prod-price": p.price,
    "prod-stock": copy ? 0 : p.stock_quantity,
    sku: copy ? "" : p.sku,
    family: p.variant_group,
    option: copy ? "" : p.variant_label,
  }))
    $(id).value = value ?? "";
  $("prod-featured").checked = !!p.featured && !copy;
  readBuilder = editSpecs($("part-fields"), p);
  $("specs").replaceChildren();
  for (const [key, value] of Object.entries(p.specifications || {}))
    addSpec(key, value);
  if (!$("specs").childElementCount) addSpec();
  photos = [p.image_url, ...(p.gallery || [])]
    .filter(Boolean)
    .map((url) => ({ url }));
  paint();
  scrollTo(0, 0);
  $("prod-name").focus();
}
const extensions = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
$("files").onchange = () => {
  const files = [...$("files").files];
  $("files").value = "";
  if (photos.length + files.length > 6)
    return text("mediaError", "Choose up to six images in total.");
  if (
    files.some(
      (f) => !Object.hasOwn(extensions, f.type) || !f.size || f.size > 5242880,
    )
  )
    return text("mediaError", "Use JPG, PNG or WebP files up to 5 MB each.");
  for (const file of files)
    photos.push({ file, preview: URL.createObjectURL(file) });
  text("mediaError", "");
  paint();
};
$("link").onclick = () => {
  if (photos.length >= 6)
    return text("mediaError", "Remove an image to add another.");
  try {
    const url = new URL(field("address"));
    if (url.protocol !== "https:" || url.username || url.password)
      throw Error();
    photos.push({ url: url.href });
    $("address").value = "";
    text("mediaError", "");
    paint();
  } catch {
    text("mediaError", "Enter a public HTTPS image URL.");
  }
};
async function images() {
  const store = supabase.storage.from("bytehub-catalog");
  for (const item of photos) {
    if (item.url) continue;
    const image = new Image();
    image.src = item.preview;
    try {
      await image.decode();
    } catch {
      throw Error("Unreadable image. Remove it and select another.");
    }
    const path = crypto.randomUUID() + "." + extensions[item.file.type];
    const { error } = await store.upload(path, item.file, {
      contentType: item.file.type,
      upsert: false,
    });
    if (error)
      throw Error(
        "Image upload failed. Check the storage bucket and your admin access.",
      );
    item.url = store.getPublicUrl(path).data.publicUrl;
  }
  return photos.map((p) => p.url);
}
$("product-form").onsubmit = async (e) => {
  e.preventDefault();
  if (saving) return;
  saving = $("fields").disabled = true;
  try {
    const name = field("prod-name"),
      group = field("family"),
      option = field("option");
    if (!name) throw Error("Enter a product name.");
    if (Boolean(group) !== Boolean(option))
      throw Error(
        "Enter both the variant group and option label, or clear both.",
      );
    if (field("address"))
      throw Error("Use Add URL or clear the image URL before saving.");
    const specs = new Map(),
      seen = new Set();
    for (const row of $("specs").children) {
      const [k, v] = [...row.querySelectorAll("input")].map((n) =>
        n.value.trim(),
      );
      if (!k && !v) continue;
      if (!k || !v || seen.has(k.toLowerCase()))
        throw Error("Use unique specification names and fill both fields.");
      seen.add(k.toLowerCase());
      specs.set(k, v);
    }
    text("error", "Saving…");
    const [cover, ...gallery] = await images();
    const data = {
      name,
      brand: field("prod-brand") || null,
      category_id: field("prod-category"),
      price: Number(field("prod-price")),
      stock_quantity: Number(field("prod-stock")),
      description: field("prod-desc"),
      featured: $("prod-featured").checked,
      image_url: cover || null,
      gallery,
      sku: field("sku") || null,
      variant_group: group || null,
      variant_label: option || null,
      specifications: Object.fromEntries(specs),
      ...readBuilder(),
    };
    const table = supabase.from("products");
    const result = editing
      ? await table
          .update(data)
          .eq("id", editing.id)
          .eq("product_version", editing.product_version)
          .select("id")
          .maybeSingle()
      : await table.insert([data]);
    if (result.error)
      throw Error(
        result.error.code === "23505"
          ? "This SKU or variant option is already in use."
          : "Save failed. Check product details and migration 007.",
      );
    if (editing && !result.data)
      throw Error(
        "This listing changed. Cancel and refresh before editing again.",
      );
    closeForm();
    await refresh("Product saved.");
  } catch (err) {
    text("error", err.message || "Save failed. Try again.");
  } finally {
    saving = $("fields").disabled = false;
  }
};
$("addSpec").onclick = () => addSpec();
$("add").onclick = () => openForm();
$("cancel").onclick = () => {
  closeForm();
  refresh();
};
$("prev").onclick = () => {
  page--;
  render();
};
$("next").onclick = () => {
  page++;
  render();
};
for (const id of ["search", "category", "type"])
  $(id).oninput = () => {
    page = 0;
    render();
  };
$("logout").onclick = async () => {
  const { error } = await supabase.auth.signOut();
  if (!error) location.replace("index.html");
  else text("message", "Sign out failed.");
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
    await refresh();
  } catch {
    text("message", "Could not verify admin access. Reload to retry.");
  }
}
start();
