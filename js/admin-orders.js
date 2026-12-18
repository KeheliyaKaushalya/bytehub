import { supabase } from "./client";
import "./script.js";

document.addEventListener("DOMContentLoaded", async () => {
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
    loadOrders();
  } else {
    window.location.href = "index.html";
  }

  document
    .getElementById("admin-logout-btn")
    .addEventListener("click", async () => {
      await supabase.auth.signOut();
      window.location.href = "index.html";
    });
});

async function loadOrders() {
  const { data: orders, error } = await supabase
    .from("orders")
    .select("*, user_profiles(full_name, phone), order_items(*)")
    .order("created_at", { ascending: false });

  if (error || !orders) return;

  let html = `
                <div class="table-container">
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Order ID</th>
                                <th>Customer</th>
                                <th>Items</th>
                                <th>Total</th>
                                <th>Status</th>
                                <th>Date</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

  const next = {
    pending: ["processing", "cancelled"],
    processing: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: [],
  };
  orders.forEach((order) => {
    html += `
                    <tr>
                        <td><strong>${order.id.substring(0, 8).toUpperCase()}</strong></td>
                        <td>
                            ${escapeHtml(order.recipient_name || order.user_profiles?.full_name || "N/A")}<br>
                            <small style="color: var(--light-color);">${escapeHtml(order.recipient_phone || order.user_profiles?.phone || "")}</small>
                        </td>
                        <td>${order.order_items?.length || 0} items</td>
                        <td><strong>Rs.${parseFloat(order.total_amount).toLocaleString()}</strong></td>
                        <td><span class="status-badge status-${order.status}">${order.status}</span></td>
                        <td>${new Date(order.created_at).toLocaleDateString()}</td>
                        <td>
                            <div class="admin-table-actions">
                                <select aria-label="Order status" ${next[order.status].length ? "" : "disabled"} onchange="updateStatus('${order.id}', this.value, '${order.status}')" style="padding: 0.5rem; font-size: 1.2rem;">
                                 ${[order.status, ...next[order.status]].map((s) => `<option value="${s}">${s[0].toUpperCase() + s.slice(1)}</option>`).join("")}
                                </select>
                                <button class="btn btn-primary" onclick="viewOrderDetails('${order.id}')" style="padding: 0.5rem 1rem; font-size: 1.2rem;">View</button>
                            </div>
                        </td>
                    </tr>
                `;
  });

  html += "</tbody></table></div>";
  document.getElementById("admin-orders-table").innerHTML = html;
}

async function updateStatus(orderId, status, previous) {
  const updateData = { status };
  if (
    status === "cancelled" &&
    !confirm("Cancel this order and return available items to stock?")
  )
    return loadOrders();
  if (status === "shipped") {
    const reference = prompt(
      "Enter the carrier tracking reference, or leave blank if unavailable.",
    );
    if (reference === null) return loadOrders();
    updateData.tracking_number = reference.trim() || null;
  }
  const { error } = await supabase
    .from("orders")
    .update(updateData)
    .eq("id", orderId)
    .eq("status", previous)
    .select("id")
    .single();
  if (error)
    showAlert(
      "Order changed or update denied. Check the current status.",
      "error",
    );
  else showAlert("Order status updated", "success");
  await loadOrders();
}

async function viewOrderDetails(orderId) {
  const { data: order } = await supabase
    .from("orders")
    .select("*, user_profiles(*), order_items(*)")
    .eq("id", orderId)
    .single();

  if (!order) return;

  const modal = document.createElement("div");
  modal.className = "modal-overlay active";
  modal.innerHTML = `
                <div class="modal">
                    <span class="modal-close" onclick="this.closest('.modal-overlay').remove()">&times;</span>
                    <h2>Order Details</h2>
                    <div style="margin-bottom: 2rem;">
                        <p><strong>Order ID:</strong> ${order.id}</p>
                        <p><strong>Date:</strong> ${new Date(order.created_at).toLocaleString()}</p>
                        <p><strong>Status:</strong> <span class="status-badge status-${order.status}">${order.status}</span></p>
                        ${order.tracking_number ? `<p><strong>Tracking:</strong> ${escapeHtml(order.tracking_number)}</p>` : ""}
                    </div>
                    <h3 style="margin-bottom: 1rem;">Customer Information</h3>
                    <div style="margin-bottom: 2rem; background: #f9f9f9; padding: 1rem; border-radius: 5px;">
                        <p><strong>Name:</strong> ${escapeHtml(order.recipient_name || order.user_profiles?.full_name || "N/A")}</p>
                        <p><strong>Phone:</strong> ${escapeHtml(order.recipient_phone || order.user_profiles?.phone || "N/A")}</p>
                        <p><strong>Address:</strong> ${escapeHtml(order.delivery_address || "No address recorded at checkout")}</p>
                    </div>
                    ${order.delivery_note ? `<p><strong>Delivery note:</strong> ${escapeHtml(order.delivery_note)}</p>` : ""}
                    ${order.payment_method === "cod" ? "<p>Cash on delivery</p>" : ""}
                    <h3 style="margin-bottom: 1rem;">Items</h3>
                    <div style="margin-bottom: 2rem;">
                        ${order.order_items
                          .map(
                            (item) => `
                            <div style="display: flex; justify-content: space-between; padding: 1rem 0; border-bottom: 1px solid #eee;">
                                <div>
                                    <strong>${escapeHtml(item.product_name)}</strong>
                                    <p style="font-size: 1.4rem; color: var(--light-color);">Qty: ${item.quantity}</p>
                                </div>
                                <strong>Rs.${(item.unit_price * item.quantity).toLocaleString()}</strong>
                            </div>
                        `,
                          )
                          .join("")}
                    </div>
                    <div style="text-align: right; font-size: 2rem;">
                        <strong>Total: Rs.${parseFloat(order.total_amount).toLocaleString()}</strong>
                    </div>
                </div>
            `;
  document.body.appendChild(modal);
}

Object.assign(window, { loadOrders, updateStatus, viewOrderDetails });
