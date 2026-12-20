import { approve } from "./feedback";
import "./script.js";
import { createRoot } from "react-dom/client";
import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase as db } from "./client";
import { NewPassword, Password, validate, message } from "./credentials";

type Profile = {
  full_name: string | null;
  phone: string | null;
  address: string | null;
  is_admin: boolean;
};
type Address = { id: string; label: string; address: string };
type Order = {
  recipient_name?: string;
  recipient_phone?: string;
  delivery_note?: string;
  payment_method?: string;
  status_changed_at?: string;
  id: string;
  status: string;
  created_at: string;
  total_amount: number;
  delivery_address: string | null;
  tracking_number: string | null;
  order_items: {
    id: string;
    product_name: string;
    quantity: number;
    unit_price: number;
  }[];
};
const sections = {
  overview: "Overview",
  orders: "My orders",
  profile: "Profile",
  addresses: "Addresses",
  security: "Security",
};
const icons = ["th-large", "cube", "user-o", "map-marker", "lock"];
type Section = keyof typeof sections;
const money = (v: number) => "Rs. " + Number(v).toLocaleString("en-US");
const steps = ["pending", "processing", "shipped", "delivered"];
function History({
  orders,
  compact = false,
}: {
  orders: Order[];
  compact?: boolean;
}) {
  const [cancel, setCancel] = useState("");
  const [sending, send] = useState(false);
  const [failure, fail] = useState("");
  const selected = new URLSearchParams(location.search).get("order");
  async function confirmCancel(id: string) {
    if (sending) return;
    send(true);
    const { error } = await db.rpc("cancel_pending_order", { purchase_id: id });
    if (error) {
      fail(
        "Cancellation could not be confirmed. Reload to check the order status.",
      );
      send(false);
      return;
    }
    location.replace("orders.html?order=" + id);
  }
  const [filter, setFilter] = useState("all");
  const rows = compact
    ? orders.slice(0, 3)
    : orders.filter((o) => filter === "all" || o.status === filter);
  return (
    <section className="panel">
      <div className="pair">
        <h2>{compact ? "Recent orders" : "Order history"}</h2>
        {compact ? (
          <a href="orders.html">View all →</a>
        ) : (
          <select
            aria-label="Order status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All statuses</option>
            {[...steps, "cancelled"].map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        )}
      </div>
      {!rows.length && (
        <p>
          {orders.length ? "No orders match this status." : "No orders yet. "}
          <a href="products.html">Browse products</a>
        </p>
      )}
      {rows.map((o) => (
        <details key={o.id} open={selected === o.id}>
          <summary>
            <div>
              <strong>#{o.id.slice(0, 8).toUpperCase()}</strong>
              <small>
                {new Date(o.created_at).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </small>
            </div>
            <span className={"tag " + o.status}>{o.status}</span>
            <b>{money(o.total_amount)}</b>
            <i aria-hidden="true" className="fa fa-angle-down" />
          </summary>
          {o.status !== "cancelled" && (
            <ol>
              {steps.map((s, i) => (
                <li
                  key={s}
                  className={i <= steps.indexOf(o.status) ? "reached" : ""}
                >
                  {s}
                </li>
              ))}
            </ol>
          )}
          {o.order_items.map((item) => (
            <div className="pair line" key={item.id}>
              <span>
                {item.quantity} × {item.product_name}
              </span>
              <strong>{money(item.quantity * item.unit_price)}</strong>
            </div>
          ))}
          {o.recipient_name && (
            <p>
              {o.recipient_name} · {o.recipient_phone}
            </p>
          )}
          <p>
            Delivery address · {o.delivery_address || "No address recorded"}
          </p>
          {o.tracking_number && <p>Tracking reference · {o.tracking_number}</p>}
          {o.delivery_note && <p>Delivery instructions · {o.delivery_note}</p>}
          {o.payment_method === "cod" && (
            <p>Payment method · Cash on delivery</p>
          )}
          {o.status_changed_at && (
            <small>
              Last update · {new Date(o.status_changed_at).toLocaleString()}
            </small>
          )}
          <small>Order ID · {o.id}</small>
          {o.status === "pending" &&
            (cancel === o.id ? (
              <div>
                <p>Cancel this order? This cannot be undone.</p>
                <div className="actions">
                  <button disabled={sending} onClick={() => setCancel("")}>
                    Keep order
                  </button>
                  <button
                    disabled={sending}
                    onClick={() => confirmCancel(o.id)}
                  >
                    Confirm cancellation
                  </button>
                </div>
                {failure && <p role="alert">{failure}</p>}
              </div>
            ) : (
              <div className="actions">
                <button
                  disabled={sending}
                  onClick={() => {
                    fail("");
                    setCancel(o.id);
                  }}
                >
                  Cancel order
                </button>
              </div>
            ))}
        </details>
      ))}
    </section>
  );
}

function Account({ user, start }: { user: User; start: Section }) {
  const current = (): Section => {
    const key = location.hash.slice(1);
    return Object.hasOwn(sections, key) ? (key as Section) : start;
  };
  const [tab, choose] = useState(current);
  const [profile, setProfile] = useState<Profile>();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [edit, setEdit] = useState<Address>();
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [notice, say] = useState("");
  const [loadError, fail] = useState("");
  useEffect(() => {
    const navigate = () => {
      choose(current());
      say("");
      setEdit(undefined);
    };
    window.addEventListener("hashchange", navigate);
    async function load() {
      const [p, a, o] = await Promise.all([
        db.from("user_profiles").select("*").eq("id", user.id).single(),
        db
          .from("saved_addresses")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at"),
        db
          .from("orders")
          .select("*,order_items(*)")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
      ]);
      if (p.error || a.error || o.error) {
        fail(
          a.error
            ? "Could not load saved addresses. Check that migration 002 has been applied."
            : "Could not load your account. Check your connection and try again.",
        );
        return;
      }
      setProfile(p.data);
      setAddresses(a.data);
      setOrders(o.data);
    }
    void load();
    return () => window.removeEventListener("hashchange", navigate);
  }, [user.id]);
  if (!profile)
    return (
      <div className="panel" role="status">
        {loadError ? (
          <>
            {loadError} <a href="">Retry</a>
          </>
        ) : (
          "Loading your account…"
        )}
      </div>
    );
  const name = profile.full_name || user.email?.split("@")[0] || "Customer";
  async function run(task: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    say("");
    try {
      say(await task());
    } catch (e) {
      say(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function update(values: Partial<Profile>) {
    const { data, error } = await db
      .from("user_profiles")
      .update(values)
      .eq("id", user.id)
      .select("*")
      .single();
    if (error) throw Error("Could not save your changes.");
    setProfile(data);
    const header = document.getElementById("user-name");
    if (header) header.textContent = data.full_name;
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    const text = (key: string) => String(f.get(key) || "").trim();
    void run(async () => {
      if (tab === "profile") {
        if (text("full_name").length < 2) throw Error("Enter your full name.");
        await update({ full_name: text("full_name"), phone: text("phone") });
        return "Profile saved.";
      }
      if (tab === "addresses") {
        const values = { label: text("label"), address: text("address") };
        if (!values.label || values.address.length < 5)
          throw Error("Add a label and complete delivery address.");
        const table = db.from("saved_addresses");
        const { data, error } = await (
          edit ? table.update(values).eq("id", edit.id) : table.insert(values)
        )
          .select("*")
          .single();
        if (error) throw Error("Could not save the address.");
        setAddresses(
          edit
            ? addresses.map((a) => (a.id === edit.id ? data : a))
            : [...addresses, data],
        );
        setEdit(undefined);
        form.reset();
        return "Address saved. Select “Use for delivery” to change your checkout address.";
      }
      const password = validate(f),
        old = String(f.get("current"));
      if (old === password) throw Error("Choose a different password.");
      const { error } = await db.auth.signInWithPassword({
        email: user.email!,
        password: old,
      });
      if (error) throw Error("Could not verify your current password.");
      const result = await db.auth.updateUser({
        password,
        current_password: old,
      });
      if (result.error) throw result.error;
      form.reset();
      setRevision((v) => v + 1);
      return "Password updated.";
    });
  }
  function signout(scope: "local" | "others" | "global") {
    void run(async () => {
      const { error } = await db.auth.signOut({ scope });
      if (error) throw error;
      if (scope !== "others") location.replace("login.html");
      return "Other sessions can no longer refresh. Existing access tokens may remain valid until expiry.";
    });
  }
  const active = orders.filter((o) => steps.slice(0, 3).includes(o.status));
  const total = orders.reduce(
    (s, o) => s + (o.status === "delivered" ? Number(o.total_amount) : 0),
    0,
  );
  return (
    <div className="workspace">
      <aside className="rail">
        <div className="identity">
          <b>{name[0].toUpperCase()}</b>
          <div>
            <strong>{name}</strong>
            <small>{user.email}</small>
          </div>
        </div>
        <nav>
          {Object.entries(sections).map(([key, title], i) => (
            <a
              key={key}
              aria-current={tab === key ? "page" : undefined}
              href={key === "orders" ? "orders.html" : "dashboard.html#" + key}
            >
              <i aria-hidden="true" className={"fa fa-" + icons[i]} />
              {title}
            </a>
          ))}
          {profile.is_admin && (
            <a href="admin.html">
              <i aria-hidden="true" className="fa fa-sliders" />
              Admin panel
            </a>
          )}
          <button aria-label="Sign out" onClick={() => signout("local")}>
            <i aria-hidden="true" className="fa fa-sign-out" />
            Sign out
          </button>
        </nav>
      </aside>
      <div className="content">
        <div className="pair">
          <h1>
            {tab === "overview"
              ? "Welcome, " + name.split(" ")[0]
              : sections[tab]}
          </h1>
          <a href="products.html">Shop products →</a>
        </div>
        <p className="notice" role="status">
          {busy ? "Please wait…" : notice}
        </p>
        {tab === "overview" && (
          <>
            <div className="stats">
              {[
                ["Total orders", orders.length],
                ["In progress", active.length],
                ["Delivered value", money(total)],
              ].map(([label, value]) => (
                <a key={label} href="orders.html">
                  <small>{label}</small>
                  <strong>{value}</strong>
                </a>
              ))}
            </div>
            <History orders={orders} compact />
            <section className="panel">
              <div className="pair">
                <h2>Delivery address</h2>
                <a href="#addresses">Manage →</a>
              </div>
              <p>
                {profile.address ||
                  "Choose a delivery address before placing your next order."}
              </p>
            </section>
          </>
        )}
        {tab === "orders" && <History orders={orders} />}
        {tab === "profile" && (
          <section className="panel">
            <h2>Personal details</h2>
            <form onSubmit={submit}>
              <label>
                Full name
                <input
                  required
                  autoComplete="name"
                  maxLength={100}
                  name="full_name"
                  defaultValue={name}
                />
              </label>
              <label>
                Email address
                <input readOnly value={user.email || ""} />
              </label>
              <small>
                {user.email_confirmed_at
                  ? "Email verified"
                  : "Email unconfirmed"}
              </small>
              <label>
                Phone number
                <input
                  type="tel"
                  autoComplete="tel"
                  name="phone"
                  maxLength={30}
                  defaultValue={profile.phone || ""}
                />
              </label>
              <button disabled={busy} className="primary">
                Save profile
              </button>
            </form>
          </section>
        )}
        {tab === "addresses" && (
          <>
            <section className="panel">
              <div className="pair">
                <h2>Checkout address</h2>
                <a href="cart.html">View cart →</a>
              </div>
              <p>{profile.address || "No delivery address selected."}</p>
              {profile.address && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await update({ address: "" });
                      return "Checkout address cleared.";
                    })
                  }
                >
                  Clear address
                </button>
              )}
            </section>
            <section className="panel">
              <h2>Address book</h2>
              <p>
                Checkout uses a separate copy. After editing a saved address,
                select it again to update checkout.
              </p>
              {addresses.map((a) => (
                <div className="address" key={a.id}>
                  <strong>{a.label}</strong>
                  <p>{a.address}</p>
                  <div className="actions">
                    <button
                      disabled={busy || a.address === profile.address}
                      onClick={() =>
                        run(async () => {
                          await update({ address: a.address });
                          return "Checkout address updated.";
                        })
                      }
                    >
                      {a.address === profile.address
                        ? "Selected"
                        : "Use for delivery"}
                    </button>
                    <button
                      onClick={() => {
                        say("");
                        setEdit(a);
                        setTimeout(
                          () => document.getElementById("label")?.focus(),
                          0,
                        );
                      }}
                    >
                      Edit
                    </button>
                    <button
                      disabled={busy}
                      onClick={async () => {
                        if (
                          await approve(
                            "Delete this saved address? Any checkout copy stays unchanged.",
                          )
                        )
                          void run(async () => {
                            const { error } = await db
                              .from("saved_addresses")
                              .delete()
                              .eq("id", a.id)
                              .select("id")
                              .single();
                            if (error)
                              throw Error("Could not remove this address.");
                            setAddresses(
                              addresses.filter((x) => x.id !== a.id),
                            );
                            if (edit?.id === a.id) setEdit(undefined);
                            return "Saved address deleted.";
                          });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              <form key={edit?.id || "new"} onSubmit={submit}>
                <h2>{edit ? "Edit address" : "Add an address"}</h2>
                <label>
                  Label
                  <input
                    id="label"
                    placeholder="Home or work"
                    required
                    name="label"
                    maxLength={40}
                    defaultValue={edit?.label}
                  />
                </label>
                <label>
                  Full delivery address
                  <textarea
                    name="address"
                    required
                    rows={3}
                    minLength={5}
                    maxLength={500}
                    defaultValue={edit?.address}
                    placeholder="Street, city and postal code"
                  />
                </label>
                <button className="primary" disabled={busy}>
                  Save address
                </button>
                {edit && (
                  <button type="button" onClick={() => setEdit(undefined)}>
                    Cancel
                  </button>
                )}
              </form>
            </section>
          </>
        )}
        {tab === "security" && (
          <>
            <section className="panel">
              <h2>Change password</h2>
              <form key={revision} onSubmit={submit}>
                <Password id="current" label="Current password" />
                <NewPassword />
                <button className="primary" disabled={busy}>
                  Update password
                </button>
              </form>
            </section>
            <section className="panel">
              <h2>Sessions</h2>
              <p>
                Last sign-in ·{" "}
                {user.last_sign_in_at
                  ? new Date(user.last_sign_in_at).toLocaleString()
                  : "Unavailable"}
              </p>
              <div className="actions">
                <button disabled={busy} onClick={() => signout("others")}>
                  Sign out other devices
                </button>
                <button disabled={busy} onClick={() => signout("global")}>
                  Sign out everywhere
                </button>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
export async function mountAccount(start: Section) {
  const node = document.getElementById("member")!;
  const { data, error } = await db.auth.getUser();
  if (!data.user) {
    if (error && error.status && error.status >= 500) {
      node.textContent = "Could not verify your account. Reload to retry.";
      return;
    }
    location.replace(
      "login.html?next=" +
        (start === "orders"
          ? "orders"
          : location.hash === "#addresses"
            ? "addresses"
            : "overview"),
    );
    return;
  }
  const id = data.user.id;
  db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" || (session && session.user.id !== id)) {
      node.replaceChildren();
      location.replace("login.html");
    }
  });
  createRoot(node).render(<Account start={start} user={data.user} />);
}
