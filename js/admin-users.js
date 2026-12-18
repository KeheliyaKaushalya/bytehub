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
    loadUsers();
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

async function loadUsers() {
  const { data: users, error } = await supabase
    .from("user_profiles")
    .select("*")
    .order("created_at", { ascending: false });
  if (error || !users) return;

  let html = `
                <div class="table-container">
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Full Name</th>
                                <th>Phone</th>
                                <th>Address</th>
                                <th>Admin</th>
                                <th>Registered</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

  users.forEach((user) => {
    html += `
                    <tr>
                        <td>${escapeHtml(user.full_name || "N/A")}</td>
                        <td>${escapeHtml(user.phone || "N/A")}</td>
                        <td>${escapeHtml(user.address || "N/A")}</td>
                        <td>${user.is_admin ? '<span style="color: green;"><i class="fa fa-check"></i> Yes</span>' : '<span style="color: #999;"><i class="fa fa-times"></i> No</span>'}</td>
                        <td>${new Date(user.created_at).toLocaleDateString()}</td>
                        <td>
                            <div class="admin-table-actions">
                                <button class="btn ${user.is_admin ? "btn-danger" : "btn-primary"}" onclick="toggleAdmin('${user.id}', ${!user.is_admin})" style="padding: 0.5rem 1rem; font-size: 1.2rem;">
                                    ${user.is_admin ? "Remove Admin" : "Make Admin"}
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
  });

  html += "</tbody></table></div>";
  document.getElementById("admin-users-table").innerHTML = html;
}

async function toggleAdmin(userId, isAdmin) {
  const { error } = await supabase.rpc("set_admin", {
    target: userId,
    enabled: isAdmin,
  });
  if (error) {
    showAlert("Error updating user", "error");
  } else {
    showAlert("User role updated", "success");
    loadUsers();
  }
}

Object.assign(window, { loadUsers, toggleAdmin });
