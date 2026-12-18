import { supabase } from "./client";
import { artwork } from "./store";
const $ = (id) => document.getElementById(id);
const money = (n) =>
  "Rs. " + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
function element(tag, text, cls) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
const total = (rows) =>
  rows.reduce(
    (sum, item) => sum + Math.round(item.price * 100) * item.quantity,
    0,
  ) / 100;
let initialized = false;
let committing = false;
function problem(text, reload = false) {
  const node = $("problem");
  node.hidden = !text;
  node.textContent = text;
  if (reload) {
    const link = element("a", "Refresh cart");
    link.href = "cart.html";
    const orders = element("a", "Check orders");
    orders.href = "orders.html";
    node.append(" ", link, " · ", orders);
  }
}
function step(n) {
  if (committing) return;
  const heading = $("step-heading");
  heading.textContent = [
    "Shopping cart",
    "Delivery",
    "Review order",
    "Confirmation",
  ][n];
  document.title = heading.textContent + " · ByteHub";
  document.querySelectorAll(".path li").forEach((li, i) => {
    if (i === n) li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
    li.classList.toggle("completed", i < n);
  });
  for (const [i, ids] of [
    ["cart-items-list", "checkout-btn", "keep"],
    ["shipping", "continue", "back"],
    ["review", "place"],
    ["receipt"],
  ].entries())
    ids.forEach((id) => ($(id).hidden = i !== n));
  $("layout").hidden = n === 3;
  problem("");
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function setup(user) {
  initialized = true;
  const profile = user.profile || {};
  $("recipient").value = profile.full_name || "";
  $("phone").value = profile.phone || "";
  $("destination").value = profile.address || "";
  const select = $("saved");
  select.add(new Option("Enter an address", ""));
  if (profile.address)
    select.add(
      new Option("Current checkout address", profile.address, true, true),
    );
  select.onchange = () => {
    $("destination").value = select.value;
    $("destination").setCustomValidity("");
  };
  $("destination").oninput = () => {
    select.selectedIndex = 0;
  };
  supabase
    .from("saved_addresses")
    .select("id,label,address")
    .eq("user_id", user.id)
    .order("created_at")
    .then(({ data, error }) => {
      if (error)
        $("address-hint").textContent =
          "Address book unavailable. You can enter an address below.";
      for (const a of data || [])
        select.add(new Option(a.label + " · " + a.address, a.address));
      $("saved-group").hidden = select.length <= 1;
    });
  $("back").onclick = $("edit-cart").onclick = () => step(0);
  $("edit").onclick = () => step(1);
  $("shipping").addEventListener("input", (e) =>
    e.target.setCustomValidity(""),
  );
}
function review(rows, user, onSuccess) {
  const form = $("shipping");
  const fields = Object.fromEntries(
    [...new FormData(form)].map(([key, val]) => [key, val.trim()]),
  );
  const { recipient, phone, destination, instructions } = fields;
  if (recipient.length < 2)
    $("recipient").setCustomValidity("Enter the recipient’s name.");
  if (!/^(0|\+94)[1-9]\d{8}$/.test(phone.replace(/[\s()-]/g, "")))
    $("phone").setCustomValidity(
      "Use a Sri Lankan phone number such as 077 123 4567.",
    );
  if (destination.length < 8)
    $("destination").setCustomValidity("Enter a complete street address.");
  if (!form.reportValidity()) return;
  $("recipient-summary").replaceChildren(
    element("strong", recipient),
    element("p", phone),
    element("p", destination),
  );
  if (instructions)
    $("recipient-summary").append(element("p", "Note · " + instructions));
  const lines = $("order-lines");
  lines.replaceChildren();
  for (const row of rows) {
    const line = element("div", "", "review-line");
    const thumb = element("div", "", "thumb");
    thumb.append(artwork(row.image, row.name));
    const details = element("div", row.name);
    details.append(element("small", row.quantity + " × " + money(row.price)));
    line.append(thumb, details, element("b", money(row.price * row.quantity)));
    lines.append(line);
  }
  const request_id = crypto.randomUUID();
  const expected = Object.fromEntries(
    rows.map((x) => [x.id, [x.quantity, x.price]]),
  );
  const submit = $("place");
  submit.disabled = false;
  submit.onclick = async () => {
    if (committing) return;
    committing = true;
    problem("");
    submit.textContent = "Placing order…";
    for (const id of ["place", "edit", "edit-cart"]) $(id).disabled = true;
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user.id !== user.id) throw Error("Session expired");
      const { data: id, error } = await supabase.rpc("place_order", {
        expected,
        request_id,
        ...fields,
      });
      if (error) throw error;
      if (!id) throw Error("Missing order reference");
      $("confirmation").textContent =
        "Order #" + id.slice(0, 8).toUpperCase() + " is pending confirmation.";
      $("pay").textContent = money(total(rows)) + " due on delivery.";
      $("track").href = "orders.html?order=" + encodeURIComponent(id);
      onSuccess();
      committing = false;
      step(3);
    } catch (error) {
      const changed = /changed cart|Insufficient stock/.test(error.message);
      problem(
        changed
          ? "Price, stock or quantity changed. Refresh before ordering."
          : "We could not confirm your order. Check your orders before retrying.",
        true,
      );
      submit.disabled = changed;
    } finally {
      committing = false;
      $("edit").disabled = $("edit-cart").disabled = false;
      submit.textContent = "Place order";
    }
  };
  step(2);
}
export function updatePurchase(rows, user, beginSignIn, onSuccess, failed) {
  if (!$("purchase")) return;
  $("sync-error").hidden = !failed;
  const aside = $("cart-summary-container");
  aside.classList.toggle("hidden", !rows.length);
  if (!rows.length) return;
  $("summary-items").textContent = rows.reduce((n, row) => n + row.quantity, 0);
  $("subtotal").textContent = $("summary-total").textContent = money(
    total(rows),
  );
  const blocked = rows.some((x) => x.stock < x.quantity);
  problem(blocked ? "Adjust or remove items that exceed current stock." : "");
  const start = $("checkout-btn");
  start.disabled = blocked || failed;
  start.textContent = user ? "Proceed to checkout" : "Sign in to checkout";
  start.onclick = () => {
    if (!user) {
      window.scrollTo(0, 0);
      beginSignIn();
      return;
    }
    if (!initialized) setup(user);
    $("shipping").onsubmit = (e) => {
      e.preventDefault();
      review(rows, user, onSuccess);
    };
    step(1);
  };
}
