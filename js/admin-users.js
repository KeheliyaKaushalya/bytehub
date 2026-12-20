import { supabase } from "./client";
import { manage } from "./admin-shell";
import { approve, notice } from "./feedback";
import { records, button, el, date } from "./records";
manage((id) =>
  records(
    "users",
    (start) =>
      supabase
        .from("user_profiles")
        .select("id,full_name,phone,address,is_admin,created_at", {
          count: "exact",
        })
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, start + 149),
    (u, reload) => {
      const type = u.is_admin ? "admin" : "customer",
        name = u.full_name || "Unnamed account";
      return {
        type,
        key: [name, u.phone, u.address, u.id].join(" "),
        render() {
          const row = el("div", "", "entry"),
            who = el("div"),
            address = el("div");
          who.append(
            el("b", name),
            el("small", u.phone || "No phone"),
            el("small", "Joined " + date(u.created_at)),
          );
          address.append(el("small", u.address || "No address saved"));
          const action = u.is_admin ? "Remove admin" : "Make admin";
          row.append(
            who,
            address,
            el("span", type, "pill"),
            u.id === id
              ? el("small", "Your account")
              : button(
                  action,
                  async (e) => {
                    const b = e.currentTarget;
                    if (
                      !(await approve(
                        name + " · " + (u.phone || u.id),
                        action,
                        u.is_admin
                          ? "Remove admin access?"
                          : "Grant full admin access?",
                      ))
                    )
                      return;
                    b.disabled = true;
                    const { error } = await supabase.rpc("set_admin", {
                      target: u.id,
                      enabled: !u.is_admin,
                    });
                    if (error)
                      notice("Role change failed. Check your access.", "error");
                    else notice("User role updated.");
                    await reload();
                  },
                  u.is_admin ? "danger" : "",
                ),
          );
          return row;
        },
      };
    },
    ["admin", "customer"],
  ),
);
