import { supabase } from "./client";
import { fields } from "./parts";
const $ = (id) => document.getElementById(id);
export async function showDetails(p, artwork) {
  const images = [p.image_url, ...(p.gallery || [])].filter(Boolean);
  function choose(i) {
    const media = artwork(images[i], p.name + " · " + (i + 1));
    $("focus-image").replaceChildren(media);
    $("illustration").textContent =
      media.tagName === "SPAN"
        ? "Category illustration · Actual model may vary"
        : "";
    for (const [index, button] of [...$("thumbs").children].entries())
      button.setAttribute("aria-pressed", String(index === i));
  }
  if (images.length > 1)
    images.forEach((url, i) => {
      const button = document.createElement("button");
      button.setAttribute("aria-label", "View image " + (i + 1));
      button.append(artwork(url, p.name));
      button.onclick = () => choose(i);
      $("thumbs").append(button);
    });
  choose(0);
  const table = $("attributes").querySelector("dl");
  const specs = attributes(p);
  for (const [name, value] of specs) {
    const dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = name;
    dd.textContent = value;
    table.append(dt, dd);
  }
  $("attributes").hidden = !specs.size;
  if (!p.variant_group) return;
  const panel = $("options-panel"),
    heading = document.createElement("strong");
  heading.textContent = p.variant_group + " · " + p.variant_label;
  panel.append(heading);
  const { data, error } = await supabase
    .from("products")
    .select("id,variant_label,price,stock_quantity")
    .eq("category_id", p.category_id)
    .eq("variant_group", p.variant_group)
    .order("variant_label");
  if (error) {
    panel.append("Other options could not be loaded.");
    return;
  }
  for (const item of data) {
    const link = document.createElement("a");
    link.href = "product-detail.html?id=" + encodeURIComponent(item.id);
    link.textContent =
      item.variant_label +
      " · " +
      (item.stock_quantity
        ? "Rs. " + Number(item.price).toLocaleString("en-LK")
        : "Sold out");
    if (item.id === p.id) link.setAttribute("aria-current", "page");
    panel.append(link);
  }
}

export function attributes(p) {
  const specs = new Map();
  for (const [key, value] of Object.entries(p.builder_specs || {}))
    specs.set(
      fields[key]?.split(" (")[0] || key,
      ["watts", "minimum"].includes(key)
        ? value + " W"
        : ["length", "clearance"].includes(key)
          ? value + " mm"
          : value,
    );
  for (const [name, value] of Object.entries(p.specifications || {}))
    specs.set(name, value);
  if (p.sku) specs.set("SKU", p.sku);
  return specs;
}
