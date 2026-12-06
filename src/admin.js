import {
  apiRequest,
  clearAuthSession,
  formatCurrency,
  formatDate,
  getStoredUser,
  getToken,
  saveAuthSession,
} from "./api.js";

// ==========================================
// 1. State & DOM Elements
// ==========================================
const ORDER_STATUSES = ["Placed", "Preparing", "Out for Delivery", "Delivered", "Cancelled"];
const PAYMENT_STATUSES = ["Pending", "Paid", "Failed", "Refunded"];

let currentUser = getStoredUser();
let categoriesCache = [];
let foodsCache = [];

const adminLoginView = document.getElementById("admin-login-view");
const adminWorkspace = document.getElementById("admin-workspace");
const adminLoginForm = document.getElementById("admin-login-form");
const adminLoginError = document.getElementById("admin-login-error");
const adminUserLabel = document.getElementById("admin-user-label");
const adminLogoutBtn = document.getElementById("admin-logout-btn");
const adminGlobalStatus = document.getElementById("admin-global-status");

const tabs = document.querySelectorAll(".admin-tab");
const tabPanels = document.querySelectorAll(".tab-panel");

// Overview stats
const statCustomers = document.getElementById("stat-customers");
const statFoods = document.getElementById("stat-foods");
const statOrders = document.getElementById("stat-orders");
const statRevenue = document.getElementById("stat-revenue");
const analyticsCategoriesBody = document.getElementById("analytics-categories-body");
const analyticsSubqueryBody = document.getElementById("analytics-subquery-body");
const analyticsViewNote = document.getElementById("analytics-view-note");

// Food form & table
const foodForm = document.getElementById("food-form");
const foodFormTitle = document.getElementById("food-form-title");
const foodIdInput = document.getElementById("food-id-input");
const foodNameInput = document.getElementById("food-name-input");
const foodCategoryInput = document.getElementById("food-category-input");
const foodPriceInput = document.getElementById("food-price-input");
const foodImageInput = document.getElementById("food-image-input");
const foodDescInput = document.getElementById("food-desc-input");
const foodAvailableInput = document.getElementById("food-available-input");
const foodCancelBtn = document.getElementById("food-cancel-btn");
const adminFoodBody = document.getElementById("admin-food-body");

// Category form & table
const categoryForm = document.getElementById("category-form");
const categoryFormTitle = document.getElementById("category-form-title");
const categoryIdInput = document.getElementById("category-id-input");
const categoryNameInput = document.getElementById("category-name-input");
const categoryDescInput = document.getElementById("category-desc-input");
const categoryCancelBtn = document.getElementById("category-cancel-btn");
const adminCategoriesBody = document.getElementById("admin-categories-body");

// Orders, Customers, Payments tables
const adminOrdersBody = document.getElementById("admin-orders-body");
const adminCustomersBody = document.getElementById("admin-customers-body");
const adminPaymentsBody = document.getElementById("admin-payments-body");

const adminOrderModal = document.getElementById("admin-order-modal");
const closeAdminOrderModal = document.getElementById("close-admin-order-modal");
const adminOrderModalBody = document.getElementById("admin-order-modal-body");

// ==========================================
// 2. UI Helpers
// ==========================================
function showStatus(el, msg, type = "success") {
  el.textContent = msg;
  el.className = `status-banner ${type}`;
  el.classList.remove("hidden");
}

function hideStatus(el) {
  el.classList.add("hidden");
}

function updateAuthUI() {
  const isAdmin = Boolean(getToken() && currentUser && currentUser.role === "admin");
  if (isAdmin) {
    adminLoginView.classList.add("hidden");
    adminWorkspace.classList.remove("hidden");
    adminUserLabel.textContent = currentUser.name;
    adminUserLabel.classList.remove("hidden");
    adminLogoutBtn.classList.remove("hidden");
    loadAllAdminData();
  } else {
    adminLoginView.classList.remove("hidden");
    adminWorkspace.classList.add("hidden");
    adminUserLabel.classList.add("hidden");
    adminLogoutBtn.classList.add("hidden");
  }
}

// ==========================================
// 3. Admin Login / Logout
// ==========================================
adminLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideStatus(adminLoginError);

  const email = document.getElementById("admin-email").value.trim();
  const password = document.getElementById("admin-password").value;

  try {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });

    if (data.user.role !== "admin") {
      showStatus(adminLoginError, "This account does not have admin privileges.", "error");
      return;
    }

    saveAuthSession(data.token, data.user);
    currentUser = data.user;
    adminLoginForm.reset();
    updateAuthUI();
  } catch (err) {
    showStatus(adminLoginError, err.message, "error");
  }
});

adminLogoutBtn.addEventListener("click", () => {
  clearAuthSession();
  currentUser = null;
  updateAuthUI();
});

// ==========================================
// 4. Tabs Navigation
// ==========================================
tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.tab;
    tabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");

    tabPanels.forEach((panel) => {
      panel.classList.toggle("hidden", panel.id !== `tab-${target}`);
    });
    hideStatus(adminGlobalStatus);
  });
});

// ==========================================
// 5. Load Dashboard Data
// ==========================================
async function loadAllAdminData() {
  await Promise.all([
    loadAnalytics(),
    loadCategories(),
    loadFoodItems(),
    loadOrders(),
    loadCustomers(),
    loadPayments(),
  ]);
}

async function loadAnalytics() {
  try {
    const data = await apiRequest("/analytics/summary");
    const s = data.summary || {};
    statCustomers.textContent = s.total_customers ?? 0;
    statFoods.textContent = s.total_food_items ?? 0;
    statOrders.textContent = s.total_orders ?? 0;
    statRevenue.textContent = formatCurrency(s.total_revenue ?? 0);

    analyticsViewNote.textContent = `PostgreSQL View "food_menu" rows: ${data.foodMenuViewCount ?? 0}`;

    analyticsCategoriesBody.innerHTML = "";
    (data.categoryBreakdown || []).forEach((row) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${row.category_name}</td>
        <td>${row.dish_count}</td>
        <td>${row.items_sold}</td>
        <td><strong>${formatCurrency(row.category_revenue)}</strong></td>
      `;
      analyticsCategoriesBody.appendChild(tr);
    });

    analyticsSubqueryBody.innerHTML = "";
    (data.aboveAverageDishes || []).forEach((dish) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${dish.food_name}</td>
        <td>${dish.category_name}</td>
        <td><strong>${formatCurrency(dish.price)}</strong></td>
      `;
      analyticsSubqueryBody.appendChild(tr);
    });
  } catch (err) {
    showStatus(adminGlobalStatus, `Analytics error: ${err.message}`, "error");
  }
}

// ==========================================
// 6. Categories Management
// ==========================================
async function loadCategories() {
  try {
    const data = await apiRequest("/categories");
    categoriesCache = data.categories || [];

    // Populate dropdown in Food Form
    foodCategoryInput.innerHTML = "";
    categoriesCache.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat.category_id;
      opt.textContent = cat.category_name;
      foodCategoryInput.appendChild(opt);
    });

    // Populate Categories Table
    adminCategoriesBody.innerHTML = "";
    categoriesCache.forEach((cat) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${cat.category_id}</td>
        <td><strong></strong></td>
        <td class="desc-cell"></td>
        <td>${cat.food_count ?? 0}</td>
        <td class="action-cell">
          <button type="button" class="btn btn-outline btn-xs edit-cat-btn">Edit</button>
          <button type="button" class="btn btn-danger btn-xs del-cat-btn">Delete</button>
        </td>
      `;
      tr.querySelector("strong").textContent = cat.category_name;
      tr.querySelector(".desc-cell").textContent = cat.description || "-";

      tr.querySelector(".edit-cat-btn").addEventListener("click", () => {
        categoryIdInput.value = cat.category_id;
        categoryNameInput.value = cat.category_name;
        categoryDescInput.value = cat.description || "";
        categoryFormTitle.textContent = `Edit Category #${cat.category_id}`;
        categoryCancelBtn.classList.remove("hidden");
      });

      tr.querySelector(".del-cat-btn").addEventListener("click", async () => {
        if (!confirm(`Delete category "${cat.category_name}"?`)) return;
        try {
          await apiRequest(`/categories/${cat.category_id}`, { method: "DELETE" });
          showStatus(adminGlobalStatus, "Category deleted.");
          await Promise.all([loadCategories(), loadAnalytics()]);
        } catch (err) {
          showStatus(adminGlobalStatus, err.message, "error");
        }
      });

      adminCategoriesBody.appendChild(tr);
    });
  } catch (err) {
    showStatus(adminGlobalStatus, err.message, "error");
  }
}

function resetCategoryForm() {
  categoryForm.reset();
  categoryIdInput.value = "";
  categoryFormTitle.textContent = "Add Category";
  categoryCancelBtn.classList.add("hidden");
}

categoryCancelBtn.addEventListener("click", resetCategoryForm);

categoryForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = categoryIdInput.value;
  const payload = {
    category_name: categoryNameInput.value.trim(),
    description: categoryDescInput.value.trim(),
  };

  try {
    if (id) {
      await apiRequest(`/categories/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      showStatus(adminGlobalStatus, "Category updated.");
    } else {
      await apiRequest("/categories", { method: "POST", body: JSON.stringify(payload) });
      showStatus(adminGlobalStatus, "Category created.");
    }
    resetCategoryForm();
    await Promise.all([loadCategories(), loadFoodItems(), loadAnalytics()]);
  } catch (err) {
    showStatus(adminGlobalStatus, err.message, "error");
  }
});

// ==========================================
// 7. Food Items Management
// ==========================================
async function loadFoodItems() {
  try {
    const data = await apiRequest("/food");
    foodsCache = data.food || [];

    adminFoodBody.innerHTML = "";
    foodsCache.forEach((food) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${food.food_id}</td>
        <td><strong></strong></td>
        <td class="cat-cell"></td>
        <td>${formatCurrency(food.price)}</td>
        <td>
          <button type="button" class="btn btn-xs toggle-avail-btn"></button>
        </td>
        <td class="action-cell">
          <button type="button" class="btn btn-outline btn-xs edit-food-btn">Edit</button>
          <button type="button" class="btn btn-danger btn-xs del-food-btn">Delete</button>
        </td>
      `;

      tr.querySelector("strong").textContent = food.food_name;
      tr.querySelector(".cat-cell").textContent = food.category_name;

      const availBtn = tr.querySelector(".toggle-avail-btn");
      const available = food.is_available !== false;
      availBtn.textContent = available ? "Available" : "Unavailable";
      availBtn.className = `btn btn-xs ${available ? "btn-success-soft" : "btn-danger-soft"}`;

      availBtn.addEventListener("click", async () => {
        try {
          await apiRequest(`/food/${food.food_id}/availability`, {
            method: "PATCH",
            body: JSON.stringify({ is_available: !available }),
          });
          showStatus(adminGlobalStatus, `${food.food_name} marked ${!available ? "available" : "unavailable"}.`);
          await loadFoodItems();
        } catch (err) {
          showStatus(adminGlobalStatus, err.message, "error");
        }
      });

      tr.querySelector(".edit-food-btn").addEventListener("click", () => {
        foodIdInput.value = food.food_id;
        foodNameInput.value = food.food_name;
        foodCategoryInput.value = food.category_id;
        foodPriceInput.value = food.price;
        foodImageInput.value = food.image_url || "";
        foodDescInput.value = food.description || "";
        foodAvailableInput.checked = food.is_available !== false;
        foodFormTitle.textContent = `Edit Food #${food.food_id}`;
        foodCancelBtn.classList.remove("hidden");
      });

      tr.querySelector(".del-food-btn").addEventListener("click", async () => {
        if (!confirm(`Delete "${food.food_name}"?`)) return;
        try {
          await apiRequest(`/food/${food.food_id}`, { method: "DELETE" });
          showStatus(adminGlobalStatus, "Food item deleted.");
          await Promise.all([loadFoodItems(), loadCategories(), loadAnalytics()]);
        } catch (err) {
          showStatus(adminGlobalStatus, err.message, "error");
        }
      });

      adminFoodBody.appendChild(tr);
    });
  } catch (err) {
    showStatus(adminGlobalStatus, err.message, "error");
  }
}

function resetFoodForm() {
  foodForm.reset();
  foodIdInput.value = "";
  foodAvailableInput.checked = true;
  foodFormTitle.textContent = "Add Food Item";
  foodCancelBtn.classList.add("hidden");
}

foodCancelBtn.addEventListener("click", resetFoodForm);

foodForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = foodIdInput.value;
  const payload = {
    food_name: foodNameInput.value.trim(),
    category_id: Number(foodCategoryInput.value),
    price: Number(foodPriceInput.value),
    image_url: foodImageInput.value.trim(),
    description: foodDescInput.value.trim(),
    is_available: foodAvailableInput.checked,
  };

  try {
    if (id) {
      await apiRequest(`/food/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      showStatus(adminGlobalStatus, "Food item updated.");
    } else {
      await apiRequest("/food", { method: "POST", body: JSON.stringify(payload) });
      showStatus(adminGlobalStatus, "Food item added.");
    }
    resetFoodForm();
    await Promise.all([loadFoodItems(), loadCategories(), loadAnalytics()]);
  } catch (err) {
    showStatus(adminGlobalStatus, err.message, "error");
  }
});

// ==========================================
// 8. Orders Management
// ==========================================
async function loadOrders() {
  try {
    const data = await apiRequest("/orders");
    const orders = data.orders || [];
    adminOrdersBody.innerHTML = "";

    orders.forEach((order) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>#${order.order_id}</td>
        <td class="cust-cell"></td>
        <td>${formatDate(order.order_date)}</td>
        <td>${order.item_count}</td>
        <td><strong>${formatCurrency(order.total_amount)}</strong></td>
        <td>${order.payment_method || "-"} (${order.payment_status || "-"})</td>
        <td>
          <select class="status-select"></select>
        </td>
        <td>
          <button type="button" class="btn btn-outline btn-xs view-order-btn">Items</button>
        </td>
      `;

      tr.querySelector(".cust-cell").textContent = `${order.customer_name} (${order.customer_email})`;

      const select = tr.querySelector(".status-select");
      ORDER_STATUSES.forEach((status) => {
        const opt = document.createElement("option");
        opt.value = status;
        opt.textContent = status;
        opt.selected = order.order_status === status;
        select.appendChild(opt);
      });

      select.addEventListener("change", async () => {
        try {
          await apiRequest(`/orders/${order.order_id}/status`, {
            method: "PATCH",
            body: JSON.stringify({ order_status: select.value }),
          });
          showStatus(adminGlobalStatus, `Order #${order.order_id} updated to ${select.value}.`);
          await loadAnalytics();
        } catch (err) {
          showStatus(adminGlobalStatus, err.message, "error");
        }
      });

      tr.querySelector(".view-order-btn").addEventListener("click", () => {
        openAdminOrderModal(order.order_id);
      });

      adminOrdersBody.appendChild(tr);
    });
  } catch (err) {
    showStatus(adminGlobalStatus, err.message, "error");
  }
}

async function openAdminOrderModal(orderId) {
  adminOrderModalBody.innerHTML = `<p class="muted-text">Loading...</p>`;
  adminOrderModal.classList.remove("hidden");

  try {
    const data = await apiRequest(`/orders/${orderId}`);
    const { order, items } = data;
    adminOrderModalBody.innerHTML = "";

    const info = document.createElement("div");
    info.className = "confirm-details";
    [
      `Order #${order.order_id} — ${order.order_status}`,
      `Customer: ${order.customer_name} (${order.customer_email})`,
      `Phone: ${order.customer_phone || "-"}`,
      `Address: ${order.delivery_address}`,
    ].forEach((line) => {
      const p = document.createElement("p");
      p.textContent = line;
      info.appendChild(p);
    });

    const list = document.createElement("div");
    list.className = "summary-items";
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "summary-item";
      const left = document.createElement("span");
      left.textContent = `${item.food_name} × ${item.quantity}`;
      const right = document.createElement("strong");
      right.textContent = formatCurrency(item.line_total);
      row.append(left, right);
      list.appendChild(row);
    });

    adminOrderModalBody.append(info, list);
  } catch (err) {
    adminOrderModalBody.innerHTML = `<div class="status-banner error">${err.message}</div>`;
  }
}

closeAdminOrderModal.addEventListener("click", () => adminOrderModal.classList.add("hidden"));

// ==========================================
// 9. Customers & Payments
// ==========================================
async function loadCustomers() {
  try {
    const data = await apiRequest("/users");
    const users = data.users || [];
    adminCustomersBody.innerHTML = "";

    users.forEach((u) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${u.user_id}</td>
        <td class="name-cell"></td>
        <td class="email-cell"></td>
        <td class="phone-cell"></td>
        <td><span class="status-pill">${u.role}</span></td>
        <td>${u.total_orders}</td>
        <td><strong>${formatCurrency(u.total_spent)}</strong></td>
      `;
      tr.querySelector(".name-cell").textContent = u.name;
      tr.querySelector(".email-cell").textContent = u.email;
      tr.querySelector(".phone-cell").textContent = u.phone || "-";
      adminCustomersBody.appendChild(tr);
    });
  } catch (err) {
    showStatus(adminGlobalStatus, err.message, "error");
  }
}

async function loadPayments() {
  try {
    const data = await apiRequest("/payments");
    const payments = data.payments || [];
    adminPaymentsBody.innerHTML = "";

    payments.forEach((pay) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>#${pay.payment_id}</td>
        <td>#${pay.order_id}</td>
        <td class="cust-cell"></td>
        <td>${pay.payment_method}</td>
        <td><strong>${formatCurrency(pay.amount)}</strong></td>
        <td>${formatDate(pay.payment_date)}</td>
        <td><select class="status-select"></select></td>
      `;
      tr.querySelector(".cust-cell").textContent = pay.customer_name;

      const select = tr.querySelector(".status-select");
      PAYMENT_STATUSES.forEach((st) => {
        const opt = document.createElement("option");
        opt.value = st;
        opt.textContent = st;
        opt.selected = pay.payment_status === st;
        select.appendChild(opt);
      });

      select.addEventListener("change", async () => {
        try {
          await apiRequest(`/payments/${pay.payment_id}/status`, {
            method: "PATCH",
            body: JSON.stringify({ payment_status: select.value }),
          });
          showStatus(adminGlobalStatus, `Payment #${pay.payment_id} marked ${select.value}.`);
          await loadOrders();
        } catch (err) {
          showStatus(adminGlobalStatus, err.message, "error");
        }
      });

      adminPaymentsBody.appendChild(tr);
    });
  } catch (err) {
    showStatus(adminGlobalStatus, err.message, "error");
  }
}

// Init
updateAuthUI();
