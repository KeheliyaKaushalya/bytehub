import { supabase } from "./client";
import "./script.js";

document.addEventListener("DOMContentLoaded", async () => {
  // Check admin status
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("*")
      .eq("id", session.user.id)
      .single();

    if (!profile?.is_admin) {
      window.location.href = "index.html";
      return;
    }
  } else {
    window.location.href = "index.html";
    return;
  }

  // Load stats
  const { count: productCount } = await supabase
    .from("products")
    .select("*", { count: "exact", head: true });
  const { count: userCount } = await supabase
    .from("user_profiles")
    .select("*", { count: "exact", head: true });
  const { count: orderCount } = await supabase
    .from("orders")
    .select("*", { count: "exact", head: true });
  const { data: orders } = await supabase
    .from("orders")
    .select("total_amount")
    .eq("status", "delivered");

  document.getElementById("stat-products").textContent = productCount || 0;
  document.getElementById("stat-users").textContent = userCount || 0;
  document.getElementById("stat-orders").textContent = orderCount || 0;

  const totalRevenue =
    orders?.reduce((sum, order) => sum + parseFloat(order.total_amount), 0) ||
    0;
  document.getElementById("stat-revenue").textContent =
    `Rs.${totalRevenue.toLocaleString()}`;

  // Load recent orders
  const { data: recentOrders } = await supabase
    .from("orders")
    .select("*, user_profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(5);

  if (recentOrders && recentOrders.length > 0) {
    let html = `
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Order ID</th>
                                <th>Customer</th>
                                <th>Total</th>
                                <th>Status</th>
                                <th>Date</th>
                            </tr>
                        </thead>
                        <tbody>
                `;

    recentOrders.forEach((order) => {
      html += `
                        <tr>
                            <td>${order.id.substring(0, 8).toUpperCase()}</td>
                            <td>${escapeHtml(order.user_profiles?.full_name || "N/A")}</td>
                            <td>Rs.${parseFloat(order.total_amount).toLocaleString()}</td>
                            <td><span class="status-badge status-${order.status}">${order.status}</span></td>
                            <td>${new Date(order.created_at).toLocaleDateString()}</td>
                        </tr>
                    `;
    });

    html += "</tbody></table>";
    document.getElementById("recent-orders").innerHTML = html;
  } else {
    document.getElementById("recent-orders").innerHTML =
      "<p>No orders yet.</p>";
  }

  // Admin logout
  document
    .getElementById("admin-logout-btn")
    .addEventListener("click", async () => {
      await supabase.auth.signOut();
      window.location.href = "index.html";
    });
});

Object.assign(window, {});
