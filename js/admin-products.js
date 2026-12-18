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
    loadAdminProducts();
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

async function loadAdminProducts() {
  const { data, error } = await supabase
    .from("products")
    .select("*, categories(name)");
  if (error) {
    showAlert("Could not load products: " + error.message, "error");
    return;
  }

  let html = `
                <button class="btn btn-primary" onclick="showProductModal()" style="margin-bottom: 2rem;">
                    <i class="fa fa-plus"></i> Add New Product
                </button>
                <div class="table-container">
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Image</th>
                                <th>Name</th>
                                <th>Category</th>
                                <th>Price</th>
                                <th>Stock</th>
                                <th>Featured</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

  data.forEach((product) => {
    html += `
                    <tr>
                        <td><img src="${escapeHtml(product.image_url || "https://placehold.co/60x60")}" alt="" style="width: 60px; height: 60px; object-fit: cover; border-radius: 5px;"></td>
                        <td>${escapeHtml(product.name)}</td>
                        <td>${escapeHtml(product.categories?.name || "N/A")}</td>
                        <td>Rs.${parseFloat(product.price).toLocaleString()}</td>
                        <td>${product.stock_quantity}</td>
                        <td>${product.featured ? '<span style="color: green;"><i class="fa fa-check"></i></span>' : '<span style="color: #999;"><i class="fa fa-times"></i></span>'}</td>
                        <td>
                            <div class="admin-table-actions">
                                <button class="btn btn-primary" onclick="editProductAdmin('${product.id}')" style="padding: 0.5rem 1rem;">Edit</button>
                                <button class="btn btn-danger" onclick="deleteProduct('${product.id}')" style="padding: 0.5rem 1rem;">Delete</button>
                            </div>
                        </td>
                    </tr>
                `;
  });

  html += "</tbody></table></div>";
  document.getElementById("admin-products-table").innerHTML = html;
}

function editProductAdmin(productId) {
  // Uses the shared modal from js/script.js (validation, error messages, category + featured)
  showProductModal(productId);
}

Object.assign(window, { loadAdminProducts, editProductAdmin });
