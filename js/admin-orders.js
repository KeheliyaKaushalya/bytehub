import { supabase } from "./client";
import { manage } from "./admin-shell";
import { approve, ask, notice } from "./feedback";
import { records, button, el, date, modal } from "./records";
const next = {
  pending: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};
const money = (n) => "Rs. " + Number(n).toLocaleString("en-LK");
const name = (o) => o.recipient_name || o.user_profiles?.full_name || "Guest";
const phone = (o) => o.recipient_phone || o.user_profiles?.phone || "";
function show(o) {
  const d = modal("Order details");
  d.append(
    el("p", o.id + " · " + date(o.created_at)),
    el("span", o.status, "pill " + o.status),
    el("h3", "Delivery"),
    el(
      "div",
      [
        name(o),
        phone(o),
        o.delivery_address || "No delivery address recorded",
        o.delivery_note,
        o.payment_method === "cod" ? "Cash on delivery" : "",
        o.tracking_number ? "Tracking reference · " + o.tracking_number : "",
      ]
        .filter(Boolean)
        .join("\n"),
      "delivery",
    ),
    el("h3", "Items"),
  );
  for (const i of o.order_items || []) {
    const line = el("div", "", "row");
    line.append(
      el("b", i.quantity + " × " + i.product_name),
      el("span", money(i.unit_price * i.quantity)),
    );
    d.append(line);
  }
  d.append(
    el("h3", "Total · " + money(o.total_amount)),
    button("Close", () => d.close(), "solid"),
  );
  d.showModal();
}
function format(o, reload) {
  return {
    type: o.status,
    key: [o.id, name(o), phone(o), o.tracking_number].join(" "),
    render() {
      const row = el("div", "", "entry"),
        who = el("div"),
        cost = el("div"),
        actions = el("div", "", "actions");
      who.append(
        el("b", name(o)),
        el(
          "small",
          "#" + o.id.slice(0, 8).toUpperCase() + " · " + date(o.created_at),
        ),
        el("small", phone(o)),
      );
      const units = (o.order_items || []).reduce((n, i) => n + i.quantity, 0);
      cost.append(
        el("b", money(o.total_amount)),
        el("small", units + (units === 1 ? " unit" : " units")),
      );
      if (next[o.status]?.length) {
        const select = el("select");
        select.setAttribute("aria-label", "Order status");
        select.add(new Option("Update status", ""));
        for (const s of next[o.status])
          select.add(new Option(s[0].toUpperCase() + s.slice(1), s));
        select.onchange = async () => {
          const status = select.value;
          select.value = "";
          if (!status) return;
          const patch = { status };
          if (status === "shipped") {
            const ref = await ask(
              "You can leave the tracking reference blank.",
              "Mark shipped",
              "Ship this order?",
              "Carrier tracking reference",
            );
            if (ref === null) return;
            patch.tracking_number = ref || null;
          } else if (
            !(await approve(
              status === "cancelled"
                ? "Available items will be returned to stock."
                : "Move order #" + o.id.slice(0, 8) + " to " + status + "?",
              status === "cancelled" ? "Cancel order" : "Confirm",
              "Update order",
            ))
          )
            return;
          select.disabled = true;
          const { error } = await supabase
            .from("orders")
            .update(patch)
            .eq("id", o.id)
            .eq("status", o.status)
            .select("id")
            .single();
          if (error)
            notice(
              "Order changed or update denied. Check its status.",
              "error",
            );
          else notice("Order status updated.");
          await reload();
        };
        actions.append(select);
      }
      actions.append(button("View", () => show(o), "solid"));
      row.append(who, cost, el("span", o.status, "pill " + o.status), actions);
      return row;
    },
  };
}
manage(() =>
  records(
    "orders",
    (start) =>
      supabase
        .from("orders")
        .select("*, user_profiles(full_name, phone), order_items(*)", {
          count: "exact",
        })
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, start + 149),
    format,
    Object.keys(next),
  ),
);
