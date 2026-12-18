import { supabase } from "./client";
import "./script.js";

// Additional dashboard functionality
document.addEventListener("DOMContentLoaded", async () => {
  // Load order stats
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) {
    const { data: orders } = await supabase
      .from("orders")
      .select("*")
      .eq("user_id", session.user.id);

    if (orders) {
      document.getElementById("total-orders").textContent = orders.length;
      const totalSpent = orders
        .filter((o) => o.status === "delivered")
        .reduce((sum, order) => sum + parseFloat(order.total_amount), 0);
      document.getElementById("total-spent").textContent =
        `Rs.${totalSpent.toLocaleString()}`;
    }
  }

  // Logout sidebar button
  document
    .getElementById("logout-sidebar")
    ?.addEventListener("click", handleLogout);
});

Object.assign(window, {});
