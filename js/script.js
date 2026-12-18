import { editSpecs } from "./parts";
import { updatePurchase } from "./checkout";
import { supabase } from "./client";
import { mountShop, home, catalog, artwork } from "./store";
import "font-awesome/css/font-awesome.min.css";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
// DOM Elements
let navbar, loginDropdown;
let currentUser = null;

// Initialize Application
document.addEventListener("DOMContentLoaded", async () => {
  mountShop();
  // Cache DOM elements
  navbar = document.querySelector(".navbar");
  loginDropdown = document.getElementById("login-dropdown");

  // Initialize UI
  initUI();

  // Check authentication status
  busy = true;
  if (location.pathname.endsWith("/reset-password.html")) {
    document.getElementById("login-btn")?.remove();
    return;
  }
  await checkAuth();
  const originalId = currentUser?.id;
  supabase.auth.onAuthStateChange((event, session) => {
    if (
      event === "SIGNED_OUT" &&
      originalId &&
      !document.getElementById("member")
    )
      location.replace("login.html");
    if (
      event === "SIGNED_IN" &&
      session?.user.id !== currentUser?.id &&
      !signingIn &&
      !document.getElementById("member")
    )
      location.reload();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });

  // Load cart
  await loadCart();

  busy = false;
  // Load page-specific content
  loadPageContent();
});

// UI Initialization
function initUI() {
  // Login button
  const loginBtn = document.getElementById("login-btn");
  if (loginBtn) {
    loginBtn.onclick = () => {
      loginDropdown?.classList.toggle("active");
      navbar?.classList.remove("active");
    };
  }

  // Menu button
  const menuBtn = document.getElementById("menu-btn");
  if (menuBtn) {
    menuBtn.onclick = () => {
      navbar?.classList.toggle("active");
      loginDropdown?.classList.remove("active");
    };
  }

  // Login form
  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.onsubmit = handleLogin;
  }

  // Logout button
  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.onclick = handleLogout;
  }

  // Search form
  const searchFormEl = document.getElementById("search-form");
  if (searchFormEl) {
    searchFormEl.onsubmit = handleSearch;
  }
}

// Authentication Functions
async function checkAuth() {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session) {
    currentUser = session.user;
    await updateUserProfile();
    showAuthenticatedUI();
  } else {
    currentUser = null;
    showGuestUI();
  }
}

async function updateUserProfile() {
  if (!currentUser) return;

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (profile) {
    currentUser.profile = profile;
  }
}

function showAuthenticatedUI() {
  const guestDiv = document.getElementById("auth-guest");
  const userDiv = document.getElementById("auth-user");
  const userNameSpan = document.getElementById("user-name");

  if (guestDiv) guestDiv.style.display = "none";
  if (userDiv) userDiv.style.display = "block";
  if (
    userDiv &&
    currentUser?.profile?.is_admin &&
    !userDiv.querySelector(".admin-link")
  )
    userDiv.insertAdjacentHTML(
      "beforeend",
      '<a class="btn admin-link" href="admin.html">Admin panel</a>',
    );
  if (userNameSpan && currentUser?.profile) {
    userNameSpan.textContent =
      currentUser.profile.full_name || currentUser.email;
  }
}

function showGuestUI() {
  const guestDiv = document.getElementById("auth-guest");
  const userDiv = document.getElementById("auth-user");

  if (guestDiv) guestDiv.style.display = "block";
  if (userDiv) userDiv.style.display = "none";
}

let signingIn = false;
async function handleLogin(e) {
  e.preventDefault();

  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;

  // Validation
  if (!validateEmail(email)) {
    showAlert("Please enter a valid email address", "error");
    return;
  }

  if (password.length < 6) {
    showAlert("Password must be at least 6 characters", "error");
    return;
  }

  signingIn = true;
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  signingIn = false;

  if (error) {
    showAlert(error.message, "error");
    return;
  }

  currentUser = data.user;
  await updateUserProfile();
  showAuthenticatedUI();
  await loadCart();
  loginDropdown?.classList.remove("active");
  location.reload();
}

async function handleLogout() {
  const { error } = await supabase.auth.signOut({ scope: "local" });

  if (error) {
    showAlert(error.message, "error");
    return;
  }

  currentUser = null;
  showGuestUI();

  location.replace("index.html");
}
// Cart Functions
let cart = [];
let syncFailed = false;
let busy = false;
function refreshCart() {
  renderCart();
  updateCartPageUI();
}

function productLine(p, quantity) {
  return {
    id: p.id,
    name: p.name,
    price: Number(p.price),
    image: p.image_url,
    stock: p.stock_quantity,
    quantity,
  };
}

async function loadCart() {
  syncFailed = false;
  cart = [];
  try {
    let guest = [];
    try {
      const saved = JSON.parse(localStorage.getItem("cart") || "[]");
      if (Array.isArray(saved))
        guest = saved.filter(
          (x) =>
            typeof x?.id === "string" &&
            /^[a-f0-9-]+$/i.test(x.id) &&
            Number.isSafeInteger(x.quantity) &&
            x.quantity > 0,
        );
    } catch {
      showAlert("Saved cart could not be read", "error");
    }
    if (currentUser) {
      const { data } = await supabase
        .from("cart_items")
        .select("quantity, products(*)")
        .eq("user_id", currentUser.id)
        .throwOnError();
      cart = data.map((row) => productLine(row.products, row.quantity));
    }
    if (guest.length) {
      const { data } = await supabase
        .from("products")
        .select("*")
        .in(
          "id",
          guest.map((x) => x.id),
        )
        .throwOnError();
      const merged = new Map(cart.map((x) => [x.id, x]));
      const changes = [];
      let adjusted = data.length !== guest.length;
      for (const p of data) {
        const old = merged.get(p.id)?.quantity || 0;
        const local = guest.find((x) => x.id === p.id);
        if (!local) continue;
        const wanted = old + local.quantity;
        const qty = Math.max(old, Math.min(p.stock_quantity, wanted));
        if (qty !== wanted) adjusted = true;
        if (qty > old) {
          merged.set(p.id, productLine(p, qty));
          if (currentUser)
            changes.push({
              user_id: currentUser.id,
              product_id: p.id,
              quantity: qty,
            });
        }
      }
      if (changes.length)
        await supabase
          .from("cart_items")
          .upsert(changes, { onConflict: "user_id,product_id" })
          .throwOnError();
      cart = [...merged.values()];
      if (currentUser) localStorage.removeItem("cart");
      else localStorage.setItem("cart", JSON.stringify(cart));
      if (adjusted)
        showAlert("Some items were unavailable. Review your cart.", "error");
    }
  } catch {
    syncFailed = true;
    showAlert("Cart sync failed. Reload to retry.", "error");
  }
  refreshCart();
}

async function changeCart(id, value, add = false) {
  if (busy) return;
  busy = true;
  const layout = document.getElementById("layout");
  if (layout) layout.inert = true;
  try {
    const old = cart.find((x) => x.id === id);
    const qty = add ? (old?.quantity || 0) + value : value;
    if (!Number.isSafeInteger(qty) || qty < 0 || (add && value < 1))
      return showAlert("Enter a positive whole quantity", "error");
    const next = cart.slice();
    if (qty) {
      const { data: p } = await supabase
        .from("products")
        .select("*")
        .eq("id", id)
        .single()
        .throwOnError();
      if (qty > p.stock_quantity)
        return showAlert("Only " + p.stock_quantity + " in stock", "error");
      next[old ? cart.indexOf(old) : cart.length] = productLine(p, qty);
    } else if (old) next.splice(cart.indexOf(old), 1);
    if (currentUser) {
      const table = supabase.from("cart_items");
      if (qty)
        await table
          .upsert(
            { user_id: currentUser.id, product_id: id, quantity: qty },
            { onConflict: "user_id,product_id" },
          )
          .throwOnError();
      else
        await table
          .delete()
          .eq("user_id", currentUser.id)
          .eq("product_id", id)
          .throwOnError();
    } else localStorage.setItem("cart", JSON.stringify(next));
    cart = next;
    refreshCart();
    if (add) showAlert("Added to cart");
  } catch {
    showAlert("Cart change failed. Reload and try again.", "error");
  } finally {
    if (layout) layout.inert = false;
    busy = false;
  }
}
function addToCart(id, qty = 1) {
  return changeCart(id, qty, true);
}
function removeFromCart(id) {
  return changeCart(id, 0);
}
function updateCartQuantity(id, qty) {
  return changeCart(id, qty);
}

function renderCart() {
  const counter = document.getElementById("count");
  if (counter)
    counter.textContent = cart.reduce((n, row) => n + row.quantity, 0);
}

// Search Function
function handleSearch(e) {
  e.preventDefault();
  const query = document.getElementById("search-box").value.trim();
  if (query) {
    window.location.href = `products.html?search=${encodeURIComponent(query)}`;
  }
}

// Load Page-Specific Content
function loadPageContent() {
  const path = window.location.pathname;
  if (path.includes("admin")) return;

  if (path.endsWith("/builder.html")) {
    import("./builder").then(({ mountBuilder }) =>
      mountBuilder(artwork, async (rows) => {
        if (busy || syncFailed) throw Error("Reload to sync the cart.");
        busy = true;
        try {
          if (currentUser) {
            const parts = rows.map((p) => ({
              id: p.id,
              slot: p.builder_slot,
              price: p.price,
              specs: p.builder_specs,
            }));
            await supabase.rpc("add_build", { parts }).throwOnError();
          } else {
            const saved = JSON.parse(localStorage.getItem("cart") || "[]");
            const next = new Map(saved.map((line) => [line.id, line]));
            for (const row of rows) {
              const qty = Number(next.get(row.id)?.quantity || 0) + 1;
              if (!Number.isSafeInteger(qty) || qty > row.stock_quantity)
                throw Error("Stock exceeded");
              next.set(row.id, productLine(row, qty));
            }
            localStorage.setItem("cart", JSON.stringify([...next.values()]));
          }
          location.assign("cart.html");
        } finally {
          busy = false;
        }
      }),
    );
  } else if (path.includes("products.html")) {
    catalog(addToCart);
  } else if (path.includes("product-detail.html")) {
    loadProductDetail();
  } else if (path.includes("index.html") || path.endsWith("/")) {
    home(addToCart);
  } else if (path.includes("cart.html")) {
    loadCartPage();
  } else if (path.includes("faq.html")) {
    loadFAQs();
  } else if (path.includes("contact.html")) {
    setupContactForm();
  }
}
async function loadProductDetail() {
  const urlParams = new URLSearchParams(window.location.search);
  const productId = urlParams.get("id");

  if (!productId) {
    window.location.href = "products.html";
    return;
  }

  const { data: product, error } = await supabase
    .from("products")
    .select("*, categories(name)")
    .eq("id", productId)
    .single();

  if (error || !product) {
    document.getElementById("product-detail-container").innerHTML =
      "<p>Product not found</p>";
    return;
  }

  const brand = document.getElementById("product-brand");
  if (brand && product.brand) {
    brand.textContent = product.brand;
    brand.href =
      "products.html?brand=" + encodeURIComponent(product.brand.toLowerCase());
  }
  document.title = `${product.name} - ByteHub`;

  const imageEl = document.getElementById("product-image");
  const nameEl = document.getElementById("product-name");
  const priceEl = document.getElementById("product-price");
  const descEl = document.getElementById("product-description");
  const stockEl = document.getElementById("product-stock");
  const categoryEl = document.getElementById("product-category");
  const addBtn = document.getElementById("add-to-cart-btn");

  if (imageEl) {
    const media = artwork(product.image_url, product.name);
    imageEl.replaceWith(media);
    if (media.tagName === "SPAN")
      media.after("Category illustration · Actual model may vary");
    document.getElementById("quantity").max = product.stock_quantity;
  }
  if (nameEl) nameEl.textContent = product.name;
  if (priceEl)
    priceEl.textContent = `Rs.${parseFloat(product.price).toLocaleString()}/-`;
  if (descEl)
    descEl.textContent = product.description || "No description available.";
  if (stockEl)
    stockEl.textContent =
      product.stock_quantity > 0
        ? `${product.stock_quantity} in stock`
        : "Out of Stock";
  if (categoryEl)
    categoryEl.textContent = product.categories?.name || "Uncategorized";
  if (addBtn) {
    addBtn.disabled = product.stock_quantity < 1;
    addBtn.onclick = () => {
      const qty = Number(document.getElementById("quantity")?.value);

      addToCart(product.id, qty);
    };
  }
}
// Load Cart Page
function loadCartPage() {
  updateCartPageUI();
}

function updateCartPageUI() {
  const container = document.getElementById("cart-items-list");

  if (!container) return;
  updatePurchase(
    cart,
    currentUser,
    () => {
      loginDropdown?.classList.add("active");
      document.getElementById("login-email")?.focus();
    },
    () => {
      cart = [];
      renderCart();
    },
    syncFailed,
  );
  if (cart.length === 0) {
    container.innerHTML =
      '<div class="empty-state"><i class="fa fa-shopping-cart"></i><h3>Your cart is empty</h3><p>Add some products to get started</p><a href="products.html" class="btn">Browse Products</a></div>';
    document.getElementById("cart-summary-container")?.classList.add("hidden");
    return;
  }

  let html = "";

  cart.forEach((item) => {
    const itemTotal = item.price * item.quantity;

    html += `
            <div class="cart-item">
                <div class="thumb"></div>
                <div class="cart-item-info">
                    <h3><a href="product-detail.html?id=${item.id}">${escapeHtml(item.name)}</a></h3>
                    <p class="price">Rs. ${item.price.toLocaleString("en-US")} each</p>
                    <small class="${item.stock < item.quantity ? "short" : ""}">${item.stock === 0 ? "Out of stock" : item.stock < item.quantity ? "Only " + item.stock + " available" : "In stock"}</small>
                </div>
                <div class="quantity-control">
                    <button ${item.quantity === 1 ? "disabled" : ""} aria-label="Decrease quantity" onclick="updateCartQuantity('${item.id}', ${Math.min(item.quantity - 1, item.stock) || item.quantity - 1})">-</button>
                    <span>${item.quantity}</span>
                    <button aria-label="Increase quantity" onclick="updateCartQuantity('${item.id}', ${item.quantity + 1})">+</button>
                </div>
                <p class="item-total">Rs. ${itemTotal.toLocaleString("en-US", { maximumFractionDigits: 2 })}</p>
                <button aria-label="Remove from cart" onclick="removeFromCart('${item.id}')" class="btn btn-danger" style="padding: 0.5rem 1rem;"><i class="fa fa-trash"></i></button>
            </div>
        `;
  });

  container.innerHTML = html;

  container
    .querySelectorAll(".thumb")
    .forEach((node, i) => node.append(artwork(cart[i].image, cart[i].name)));
}

// Load FAQs
async function loadFAQs() {
  const container = document.getElementById("faq-container");
  if (!container) return;

  const { data, error } = await supabase
    .from("faqs")
    .select("*")
    .order("sort_order");

  if (error || !data) return;

  let html = "";
  data.forEach((faq, index) => {
    html += `
            <div class="faq-item">
                <div class="faq-question" onclick="toggleFAQ(${index})">
                    <span>${escapeHtml(faq.question)}</span>
                    <i class="fa fa-chevron-down"></i>
                </div>
                <div class="faq-answer">${escapeHtml(faq.answer)}</div>
            </div>
        `;
  });

  container.innerHTML = html;
}

function toggleFAQ(index) {
  const items = document.querySelectorAll(".faq-item");
  if (items[index]) {
    items[index].classList.toggle("active");
  }
}

function setupContactForm() {
  const contactForm = document.getElementById("contact-form");
  if (contactForm) {
    contactForm.onsubmit = async (e) => {
      e.preventDefault();

      const name = document.getElementById("contact-name").value;
      const email = document.getElementById("contact-email").value;
      const subject = document.getElementById("contact-subject").value;
      const message = document.getElementById("contact-message").value;

      // Validation
      if (!name || name.length < 2) {
        showAlert("Please enter your name", "error");
        return;
      }

      if (!validateEmail(email)) {
        showAlert("Please enter a valid email", "error");
        return;
      }

      if (!message || message.length < 10) {
        showAlert("Please enter a message (at least 10 characters)", "error");
        return;
      }

      const { error } = await supabase
        .from("contacts")
        .insert([{ name, email, subject, message }]);

      if (error) {
        showAlert("Error sending message", "error");
      } else {
        showAlert("Message sent successfully!", "success");
        contactForm.reset();
      }
    };
  }
}

async function deleteProduct(productId) {
  if (!confirm("Are you sure you want to delete this product?")) return;

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", productId);

  if (error) {
    console.error(error);
    showAlert("Could not delete product: " + error.message, "error");
  } else {
    showAlert("Product deleted", "success");
    loadAdminProducts();
  }
}

// Modal Functions
function showProductModal(productId = null) {
  const isEdit = Boolean(productId);

  const modal = document.createElement("div");
  modal.className = "modal-overlay active";
  modal.innerHTML = `
        <div class="modal">
            <span class="modal-close" onclick="this.closest('.modal-overlay').remove()">&times;</span>
            <h2>${isEdit ? "Edit Product" : "Add New Product"}</h2>
            <form id="product-form">
                <div class="form-group">
                    <label>Product Name</label>
                    <input type="text" id="prod-name" required>
                </div>
                <div class="form-group">
                    <label for="prod-brand">Brand (optional)</label>
                    <input type="text" id="prod-brand" maxlength="60" placeholder="e.g. Corsair">
                </div>
                <div class="form-group">
                    <label>Description</label>
                    <textarea id="prod-desc" rows="3"></textarea>
                </div>
                <div class="form-group">
                    <label>Price (Rs.)</label>
                    <input type="number" id="prod-price" required step="0.01" min="0">
                </div>
                <div class="form-group">
                    <label>Image URL</label>
                    <input type="text" id="prod-image">
                </div>
                <div class="form-group">
                    <label>Stock Quantity</label>
                    <input type="number" id="prod-stock" required step="1" min="0">
                </div>
                <div class="form-group">
                    <label>Category</label>
                    <select id="prod-category" required>
                        <option value="">Select a category</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>
                        <input type="checkbox" id="prod-featured"> Featured Product
                    </label>
                </div>
                <div class="form-group" id="part-fields"></div>
                <button type="submit" id="prod-submit" class="btn btn-primary">${isEdit ? "Update" : "Add"} Product</button>
            </form>
        </div>
    `;

  document.body.appendChild(modal);

  const form = document.getElementById("product-form");
  const submitBtn = document.getElementById("prod-submit");
  const submitLabel = submitBtn.textContent;
  const fields = form.querySelector("#part-fields");
  let getSpecs = editSpecs(fields);
  let originalStock;
  if (isEdit) submitBtn.disabled = true;

  // Load categories first, then (when editing) the product, so the saved
  // category can be selected in the dropdown.
  (async () => {
    const { data: categories, error: catError } = await supabase
      .from("categories")
      .select("id, name")
      .order("name");

    if (catError) {
      console.error(catError);
      showAlert("Could not load categories: " + catError.message, "error");
      return;
    }

    const select = document.getElementById("prod-category");
    (categories || []).forEach((cat) => {
      const option = document.createElement("option");
      option.value = cat.id;
      option.textContent = cat.name;
      select.appendChild(option);
    });

    if (!isEdit) return;

    const { data: product, error: prodError } = await supabase
      .from("products")
      .select("*")
      .eq("id", productId)
      .single();

    if (prodError || !product) {
      console.error(prodError);
      showAlert("Could not load product details", "error");
      return;
    }

    getSpecs = editSpecs(fields, product);
    originalStock = product.stock_quantity;
    submitBtn.disabled = false;
    document.getElementById("prod-name").value = product.name || "";
    document.getElementById("prod-brand").value = product.brand || "";
    document.getElementById("prod-desc").value = product.description || "";
    document.getElementById("prod-price").value = product.price;
    document.getElementById("prod-image").value = product.image_url || "";
    document.getElementById("prod-stock").value = product.stock_quantity;
    document.getElementById("prod-featured").checked = Boolean(
      product.featured,
    );
    if (product.category_id !== null && product.category_id !== undefined) {
      select.value = String(product.category_id);
    }
  })();

  form.onsubmit = async (e) => {
    e.preventDefault();

    const name = document.getElementById("prod-name").value.trim();
    const price = parseFloat(document.getElementById("prod-price").value);
    const stock = parseInt(document.getElementById("prod-stock").value, 10);
    const categoryId = document.getElementById("prod-category").value;

    if (!name) {
      showAlert("Product name is required", "error");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      showAlert("Enter a valid price (0 or more)", "error");
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      showAlert(
        "Enter a valid stock quantity (a whole number, 0 or more)",
        "error",
      );
      return;
    }
    if (!categoryId) {
      showAlert("Please choose a category", "error");
      return;
    }

    const productData = {
      ...getSpecs(),
      brand: document.getElementById("prod-brand").value.trim() || null,
      name: name,
      description: document.getElementById("prod-desc").value.trim(),
      price: price,
      image_url: document.getElementById("prod-image").value.trim(),
      stock_quantity: stock,
      category_id: categoryId,
      featured: document.getElementById("prod-featured").checked,
    };

    submitBtn.disabled = true;
    submitBtn.textContent = "Saving...";

    const { error, data: updated } = isEdit
      ? await supabase
          .from("products")
          .update(productData)
          .eq("id", productId)
          .eq("stock_quantity", originalStock)
          .select("id")
          .maybeSingle()
      : await supabase.from("products").insert([productData]);

    if (isEdit && !error && !updated) {
      showAlert(
        "Stock changed or product removed. Reopen the editor to refresh.",
        "error",
      );
      submitBtn.textContent = "Reopen to refresh";
      return;
    }
    if (error) {
      console.error(error);
      showAlert("Could not save product: " + error.message, "error");
      submitBtn.disabled = false;
      submitBtn.textContent = submitLabel;
      return;
    }

    modal.remove();
    showAlert(
      isEdit ? "Product updated successfully" : "Product added successfully",
      "success",
    );
    loadAdminProducts();
  };
}

function editProduct(productId) {
  showProductModal(productId);
}

// Validation Functions
function validateEmail(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
}

function validatePhone(phone) {
  const re = /^[\d\s\-+()]{10,}$/;
  return re.test(phone);
}

// Alert Function
// Escape text before putting it into innerHTML / attribute values
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function showAlert(message, type = "success") {
  const alertDiv = document.createElement("div");
  alertDiv.className = `alert alert-${type}`;
  alertDiv.textContent = message;
  alertDiv.style.position = "fixed";
  alertDiv.style.top = "10rem";
  alertDiv.style.right = "2rem";
  alertDiv.style.zIndex = "3000";
  alertDiv.style.maxWidth = "40rem";

  document.body.appendChild(alertDiv);

  setTimeout(() => {
    alertDiv.remove();
  }, 3000);
}

// Make functions globally available
window.addToCart = addToCart;
window.removeFromCart = removeFromCart;
window.updateCartQuantity = updateCartQuantity;
window.toggleFAQ = toggleFAQ;
window.editProduct = editProduct;
window.deleteProduct = deleteProduct;
window.showProductModal = showProductModal;

Object.assign(window, {
  showAlert,
  escapeHtml,
  handleLogout,
  showProductModal,
  deleteProduct,
  editProduct,
});
