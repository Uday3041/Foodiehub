import {
  apiRequest,
  clearAuthSession,
  FALLBACK_SVG,
  formatCurrency,
  formatDate,
  getStoredUser,
  getToken,
  resolveFoodImage,
  saveAuthSession,
} from "./api.js";

// ==========================================
// 1. Application State
// ==========================================
const CART_KEY = "foodiehub_cart";

let categories = [];
let foods = [];
let selectedCategoryId = "all";
let searchQuery = "";
let cart = loadCart();
let currentUser = getStoredUser();
let pendingCheckoutAfterAuth = false;

// ==========================================
// 2. DOM References
// ==========================================
const homeView = document.getElementById("home-view");
const checkoutView = document.getElementById("checkout-view");
const ordersView = document.getElementById("orders-view");
const profileView = document.getElementById("profile-view");

const logoLink = document.getElementById("logo-link");
const navMenu = document.getElementById("nav-menu");
const navOrdersBtn = document.getElementById("nav-orders-btn");
const navProfileBtn = document.getElementById("nav-profile-btn");
const navAuthBtn = document.getElementById("nav-auth-btn");
const navLogoutBtn = document.getElementById("nav-logout-btn");

const searchInput = document.getElementById("search-input");
const categoriesList = document.getElementById("categories-list");
const foodGrid = document.getElementById("food-grid");
const menuHeading = document.getElementById("menu-heading");
const menuCount = document.getElementById("menu-count");
const menuError = document.getElementById("menu-error");
const emptySearchState = document.getElementById("empty-search-state");
const resetFiltersBtn = document.getElementById("reset-filters-btn");

const cartCountEl = document.getElementById("cart-count");
const openCartBtn = document.getElementById("open-cart-btn");
const closeCartBtn = document.getElementById("close-cart-btn");
const cartOverlay = document.getElementById("cart-overlay");
const cartDrawer = document.getElementById("cart-drawer");
const cartItemsEl = document.getElementById("cart-items");
const cartFooterEl = document.getElementById("cart-footer");
const cartTotalEl = document.getElementById("cart-total");
const goToCheckoutBtn = document.getElementById("go-to-checkout-btn");

const backToMenuBtn = document.getElementById("back-to-menu-btn");
const checkoutLayout = document.getElementById("checkout-layout");
const checkoutForm = document.getElementById("checkout-form");
const checkoutAddressInput = document.getElementById("checkout-address");
const checkoutItemsEl = document.getElementById("checkout-items");
const checkoutTotalEl = document.getElementById("checkout-total");
const checkoutErrorEl = document.getElementById("checkout-error");
const placeOrderBtn = document.getElementById("place-order-btn");

const orderSuccessEl = document.getElementById("order-success");
const confirmNameEl = document.getElementById("confirm-name");
const confirmDetailsEl = document.getElementById("confirm-details");
const viewMyOrdersBtn = document.getElementById("view-my-orders-btn");
const continueShoppingBtn = document.getElementById("continue-shopping-btn");

const ordersBackBtn = document.getElementById("orders-back-btn");
const ordersErrorEl = document.getElementById("orders-error");
const myOrdersList = document.getElementById("my-orders-list");

const profileBackBtn = document.getElementById("profile-back-btn");
const profileStatusEl = document.getElementById("profile-status");
const profileForm = document.getElementById("profile-form");
const profileNameInput = document.getElementById("profile-name");
const profileEmailInput = document.getElementById("profile-email");
const profilePhoneInput = document.getElementById("profile-phone");
const profileRoleInput = document.getElementById("profile-role");

// Modals
const foodModalBackdrop = document.getElementById("food-modal-backdrop");
const closeFoodModalBtn = document.getElementById("close-food-modal");
const foodModalImg = document.getElementById("food-modal-img");
const foodModalCategory = document.getElementById("food-modal-category");
const foodModalTitle = document.getElementById("food-modal-title");
const foodModalDesc = document.getElementById("food-modal-desc");
const foodModalPrice = document.getElementById("food-modal-price");
const foodModalStatus = document.getElementById("food-modal-status");
const foodModalAddBtn = document.getElementById("food-modal-add-btn");

const authModalBackdrop = document.getElementById("auth-modal-backdrop");
const closeAuthModalBtn = document.getElementById("close-auth-modal");
const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const authErrorEl = document.getElementById("auth-error");
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");

const orderModalBackdrop = document.getElementById("order-modal-backdrop");
const closeOrderModalBtn = document.getElementById("close-order-modal");
const orderModalContent = document.getElementById("order-modal-content");

// ==========================================
// 3. Cart Storage & View Helpers
// ==========================================
function loadCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

function showBanner(el, message, type = "error") {
  el.textContent = message;
  el.className = `status-banner ${type}`;
  el.classList.remove("hidden");
}

function hideBanner(el) {
  el.classList.add("hidden");
}

function switchView(viewName) {
  homeView.classList.add("hidden");
  checkoutView.classList.add("hidden");
  ordersView.classList.add("hidden");
  profileView.classList.add("hidden");

  if (viewName === "home") homeView.classList.remove("hidden");
  if (viewName === "checkout") checkoutView.classList.remove("hidden");
  if (viewName === "orders") ordersView.classList.remove("hidden");
  if (viewName === "profile") profileView.classList.remove("hidden");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateNavAuthUI() {
  const loggedIn = Boolean(getToken() && currentUser);
  if (loggedIn) {
    navOrdersBtn.classList.remove("hidden");
    navProfileBtn.classList.remove("hidden");
    navLogoutBtn.classList.remove("hidden");
    navAuthBtn.classList.add("hidden");
    navProfileBtn.textContent = currentUser.name.split(" ")[0] || "Profile";
  } else {
    navOrdersBtn.classList.add("hidden");
    navProfileBtn.classList.add("hidden");
    navLogoutBtn.classList.add("hidden");
    navAuthBtn.classList.remove("hidden");
  }
}

// ==========================================
// 4. Fetch Categories & Food from Backend
// ==========================================
async function loadCategories() {
  try {
    const data = await apiRequest("/categories");
    categories = data.categories || [];
    renderCategories();
  } catch (err) {
    showBanner(menuError, `Could not load categories: ${err.message}`);
  }
}

async function loadFoodItems() {
  hideBanner(menuError);
  try {
    const params = new URLSearchParams();
    if (selectedCategoryId !== "all") {
      params.set("categoryId", selectedCategoryId);
    }
    if (searchQuery.trim() !== "") {
      params.set("search", searchQuery.trim());
    }

    const queryString = params.toString() ? `?${params.toString()}` : "";
    const data = await apiRequest(`/food${queryString}`);
    foods = data.food || [];
    renderFoodGrid();
  } catch (err) {
    foods = [];
    renderFoodGrid();
    showBanner(menuError, `Could not load menu from database: ${err.message}`);
  }
}

// ==========================================
// 5. Render Functions
// ==========================================
function renderCategories() {
  categoriesList.innerHTML = "";

  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className = "category-btn" + (selectedCategoryId === "all" ? " active" : "");
  allBtn.textContent = "All";
  allBtn.addEventListener("click", () => {
    selectedCategoryId = "all";
    renderCategories();
    loadFoodItems();
  });
  categoriesList.appendChild(allBtn);

  categories.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const isActive = String(selectedCategoryId) === String(cat.category_id);
    btn.className = "category-btn" + (isActive ? " active" : "");
    btn.textContent = cat.category_name;
    btn.addEventListener("click", () => {
      selectedCategoryId = cat.category_id;
      renderCategories();
      loadFoodItems();
    });
    categoriesList.appendChild(btn);
  });
}

function renderFoodGrid() {
  foodGrid.innerHTML = "";

  const activeCategory = categories.find(
    (c) => String(c.category_id) === String(selectedCategoryId)
  );
  menuHeading.textContent = activeCategory
    ? `${activeCategory.category_name} Menu`
    : "Popular Dishes";
  menuCount.textContent = `${foods.length} item${foods.length === 1 ? "" : "s"}`;

  if (foods.length === 0) {
    emptySearchState.classList.remove("hidden");
    return;
  }

  emptySearchState.classList.add("hidden");

  foods.forEach((food) => {
    const cartItem = cart.find((c) => Number(c.food_id) === Number(food.food_id));
    const available = food.is_available !== false;
    const imgSrc = resolveFoodImage(food);

    const card = document.createElement("article");
    card.className = "food-card";

    card.innerHTML = `
      <div class="food-img-wrap">
        <img src="${imgSrc}" alt="" class="food-image" loading="lazy" />
        ${!available ? '<span class="unavailable-badge">Unavailable</span>' : ""}
      </div>
      <div class="food-body">
        <div class="food-meta">
          <span class="food-category-tag"></span>
          <button type="button" class="details-link">Details</button>
        </div>
        <h3 class="food-name"></h3>
        <p class="food-desc"></p>
        <div class="food-footer">
          <span class="food-price"></span>
          <button type="button" class="add-to-cart-btn ${cartItem ? "in-cart" : ""}" ${
            !available ? "disabled" : ""
          }></button>
        </div>
      </div>
    `;

    const img = card.querySelector(".food-image");
    img.alt = food.food_name;
    img.addEventListener("error", () => {
      img.src = FALLBACK_SVG;
    });

    card.querySelector(".food-category-tag").textContent = food.category_name || "";
    card.querySelector(".food-name").textContent = food.food_name;
    card.querySelector(".food-desc").textContent =
      food.description || "Freshly prepared dish.";
    card.querySelector(".food-price").textContent = formatCurrency(food.price);

    const addBtn = card.querySelector(".add-to-cart-btn");
    if (!available) {
      addBtn.textContent = "Out of Stock";
    } else if (cartItem) {
      addBtn.textContent = `In Cart (${cartItem.quantity})`;
    } else {
      addBtn.textContent = "Add to Cart";
    }

    addBtn.addEventListener("click", () => addToCart(food));
    card.querySelector(".details-link").addEventListener("click", () => openFoodModal(food));
    img.addEventListener("click", () => openFoodModal(food));

    foodGrid.appendChild(card);
  });
}

function renderCart() {
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  cartCountEl.textContent = totalCount;

  cartItemsEl.innerHTML = "";

  if (cart.length === 0) {
    cartItemsEl.innerHTML = `
      <div class="cart-empty">
        <p>Your cart is empty.</p>
        <button type="button" class="btn btn-outline" id="empty-browse-btn">Browse Menu</button>
      </div>
    `;
    cartFooterEl.classList.add("hidden");
    document.getElementById("empty-browse-btn").addEventListener("click", closeCart);
    return;
  }

  cartFooterEl.classList.remove("hidden");

  let total = 0;
  cart.forEach((item) => {
    const lineTotal = Number(item.price) * item.quantity;
    total += lineTotal;

    const row = document.createElement("div");
    row.className = "cart-item";
    row.innerHTML = `
      <img src="${item.image}" alt="" class="cart-item-img" />
      <div class="cart-item-info">
        <div class="cart-item-name"></div>
        <div class="cart-item-price"></div>
        <div class="cart-item-controls">
          <div class="qty-box">
            <button type="button" class="qty-btn minus-btn">-</button>
            <span class="qty-value"></span>
            <button type="button" class="qty-btn plus-btn">+</button>
          </div>
          <button type="button" class="remove-btn">Remove</button>
        </div>
      </div>
      <div class="cart-item-total"></div>
    `;

    const img = row.querySelector(".cart-item-img");
    img.alt = item.food_name;
    img.addEventListener("error", () => {
      img.src = FALLBACK_SVG;
    });

    row.querySelector(".cart-item-name").textContent = item.food_name;
    row.querySelector(".cart-item-price").textContent = `${formatCurrency(item.price)} each`;
    row.querySelector(".qty-value").textContent = item.quantity;
    row.querySelector(".cart-item-total").textContent = formatCurrency(lineTotal);

    row.querySelector(".minus-btn").addEventListener("click", () => updateCartQty(item.food_id, -1));
    row.querySelector(".plus-btn").addEventListener("click", () => updateCartQty(item.food_id, 1));
    row.querySelector(".remove-btn").addEventListener("click", () => removeCartItem(item.food_id));

    cartItemsEl.appendChild(row);
  });

  cartTotalEl.textContent = formatCurrency(total);
}

// ==========================================
// 6. Cart Actions
// ==========================================
function addToCart(food) {
  if (food.is_available === false) return;

  const existing = cart.find((item) => Number(item.food_id) === Number(food.food_id));
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({
      food_id: food.food_id,
      food_name: food.food_name,
      price: Number(food.price),
      image: resolveFoodImage(food),
      quantity: 1,
    });
  }

  saveCart();
  renderCart();
  renderFoodGrid();
}

function updateCartQty(foodId, change) {
  const item = cart.find((entry) => Number(entry.food_id) === Number(foodId));
  if (!item) return;

  item.quantity += change;
  if (item.quantity <= 0) {
    removeCartItem(foodId);
    return;
  }

  saveCart();
  renderCart();
  renderFoodGrid();
}

function removeCartItem(foodId) {
  cart = cart.filter((item) => Number(item.food_id) !== Number(foodId));
  saveCart();
  renderCart();
  renderFoodGrid();
}

function openCart() {
  cartDrawer.classList.add("open");
  cartOverlay.classList.remove("hidden");
}

function closeCart() {
  cartDrawer.classList.remove("open");
  cartOverlay.classList.add("hidden");
}

// ==========================================
// 7. Food Details Modal
// ==========================================
function openFoodModal(food) {
  const available = food.is_available !== false;
  foodModalImg.src = resolveFoodImage(food);
  foodModalImg.alt = food.food_name;
  foodModalImg.onerror = () => {
    foodModalImg.src = FALLBACK_SVG;
  };
  foodModalCategory.textContent = food.category_name || "";
  foodModalTitle.textContent = food.food_name;
  foodModalDesc.textContent = food.description || "Freshly prepared dish.";
  foodModalPrice.textContent = formatCurrency(food.price);

  foodModalStatus.textContent = available ? "Available" : "Out of Stock";
  foodModalStatus.className = `availability-pill ${available ? "available" : "unavailable"}`;

  foodModalAddBtn.disabled = !available;
  foodModalAddBtn.textContent = available ? "Add to Cart" : "Out of Stock";
  foodModalAddBtn.onclick = () => {
    addToCart(food);
    closeFoodModal();
  };

  foodModalBackdrop.classList.remove("hidden");
}

function closeFoodModal() {
  foodModalBackdrop.classList.add("hidden");
}

// ==========================================
// 8. Authentication Modal (Login / Register)
// ==========================================
function openAuthModal(mode = "login") {
  hideBanner(authErrorEl);
  if (mode === "register") {
    tabRegister.classList.add("active");
    tabLogin.classList.remove("active");
    registerForm.classList.remove("hidden");
    loginForm.classList.add("hidden");
  } else {
    tabLogin.classList.add("active");
    tabRegister.classList.remove("active");
    loginForm.classList.remove("hidden");
    registerForm.classList.add("hidden");
  }
  authModalBackdrop.classList.remove("hidden");
}

function closeAuthModal() {
  authModalBackdrop.classList.add("hidden");
}

tabLogin.addEventListener("click", () => openAuthModal("login"));
tabRegister.addEventListener("click", () => openAuthModal("register"));
closeAuthModalBtn.addEventListener("click", closeAuthModal);

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideBanner(authErrorEl);
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  try {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    saveAuthSession(data.token, data.user);
    currentUser = data.user;
    updateNavAuthUI();
    loginForm.reset();
    closeAuthModal();

    if (pendingCheckoutAfterAuth) {
      pendingCheckoutAfterAuth = false;
      openCheckoutView();
    }
  } catch (err) {
    showBanner(authErrorEl, err.message, "error");
  }
});

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideBanner(authErrorEl);
  const name = document.getElementById("reg-name").value.trim();
  const email = document.getElementById("reg-email").value.trim();
  const phone = document.getElementById("reg-phone").value.trim();
  const password = document.getElementById("reg-password").value;

  try {
    const data = await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, phone, password }),
    });
    saveAuthSession(data.token, data.user);
    currentUser = data.user;
    updateNavAuthUI();
    registerForm.reset();
    closeAuthModal();

    if (pendingCheckoutAfterAuth) {
      pendingCheckoutAfterAuth = false;
      openCheckoutView();
    }
  } catch (err) {
    showBanner(authErrorEl, err.message, "error");
  }
});

// ==========================================
// 9. Checkout & Place Order
// ==========================================
function openCheckoutView() {
  if (cart.length === 0) return;

  if (!getToken()) {
    closeCart();
    pendingCheckoutAfterAuth = true;
    openAuthModal("login");
    showBanner(authErrorEl, "Please login or register before placing your order.", "error");
    return;
  }

  closeCart();
  hideBanner(checkoutErrorEl);
  checkoutLayout.classList.remove("hidden");
  orderSuccessEl.classList.add("hidden");

  checkoutItemsEl.innerHTML = "";
  let total = 0;
  cart.forEach((item) => {
    const lineTotal = item.price * item.quantity;
    total += lineTotal;
    const row = document.createElement("div");
    row.className = "summary-item";
    const left = document.createElement("span");
    left.textContent = `${item.food_name} × ${item.quantity}`;
    const right = document.createElement("strong");
    right.textContent = formatCurrency(lineTotal);
    row.append(left, right);
    checkoutItemsEl.appendChild(row);
  });

  checkoutTotalEl.textContent = formatCurrency(total);
  switchView("checkout");
}

checkoutForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideBanner(checkoutErrorEl);

  const delivery_address = checkoutAddressInput.value.trim();
  const payment_method = checkoutForm.querySelector('input[name="payment_method"]:checked').value;

  if (!delivery_address) {
    showBanner(checkoutErrorEl, "Please enter a delivery address.");
    return;
  }

  placeOrderBtn.disabled = true;
  placeOrderBtn.textContent = "Placing Order...";

  try {
    const payload = {
      delivery_address,
      payment_method,
      items: cart.map((item) => ({
        food_id: item.food_id,
        quantity: item.quantity,
      })),
    };

    const data = await apiRequest("/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    confirmNameEl.textContent = currentUser?.name || "Customer";
    confirmDetailsEl.innerHTML = "";

    const lines = [
      `Order ID: #${data.order.order_id}`,
      `Order Status: ${data.order.order_status}`,
      `Payment Method: ${data.payment.payment_method} (${data.payment.payment_status})`,
      `Delivery Address: ${data.order.delivery_address}`,
      `Total Paid: ${formatCurrency(data.order.total_amount)}`,
    ];
    lines.forEach((line) => {
      const p = document.createElement("p");
      p.textContent = line;
      confirmDetailsEl.appendChild(p);
    });

    cart = [];
    saveCart();
    renderCart();
    renderFoodGrid();
    checkoutForm.reset();

    checkoutLayout.classList.add("hidden");
    orderSuccessEl.classList.remove("hidden");
  } catch (err) {
    showBanner(checkoutErrorEl, err.message);
  } finally {
    placeOrderBtn.disabled = false;
    placeOrderBtn.textContent = "Place Order";
  }
});

// ==========================================
// 10. My Orders & Order Details Modal
// ==========================================
async function openMyOrders() {
  if (!getToken()) {
    openAuthModal("login");
    return;
  }

  switchView("orders");
  hideBanner(ordersErrorEl);
  myOrdersList.innerHTML = `<p class="muted-text">Loading your orders...</p>`;

  try {
    const data = await apiRequest("/orders/my");
    const orders = data.orders || [];
    myOrdersList.innerHTML = "";

    if (orders.length === 0) {
      myOrdersList.innerHTML = `
        <div class="empty-state">
          <p>You have not placed any orders yet.</p>
          <button type="button" class="btn btn-primary" id="orders-browse-btn">Browse Menu</button>
        </div>
      `;
      document.getElementById("orders-browse-btn").addEventListener("click", () => switchView("home"));
      return;
    }

    orders.forEach((order) => {
      const card = document.createElement("div");
      card.className = "card-box order-card";
      card.innerHTML = `
        <div class="order-card-top">
          <div>
            <strong>Order #${order.order_id}</strong>
            <p class="muted-text">${formatDate(order.order_date)}</p>
          </div>
          <span class="status-pill">${order.order_status}</span>
        </div>
        <div class="order-card-meta">
          <span>Items: ${order.item_count}</span>
          <span>Payment: ${order.payment_method || "-"} (${order.payment_status || "-"})</span>
          <strong>Total: ${formatCurrency(order.total_amount)}</strong>
        </div>
        <div class="order-card-actions">
          <button type="button" class="btn btn-outline btn-sm view-details-btn">View Order Details</button>
        </div>
      `;

      card.querySelector(".view-details-btn").addEventListener("click", () => {
        openOrderDetailsModal(order.order_id);
      });

      myOrdersList.appendChild(card);
    });
  } catch (err) {
    myOrdersList.innerHTML = "";
    showBanner(ordersErrorEl, err.message);
  }
}

async function openOrderDetailsModal(orderId) {
  orderModalContent.innerHTML = `<p class="muted-text">Loading details...</p>`;
  orderModalBackdrop.classList.remove("hidden");

  try {
    const data = await apiRequest(`/orders/${orderId}`);
    const { order, items } = data;

    orderModalContent.innerHTML = "";
    const meta = document.createElement("div");
    meta.className = "confirm-details";
    [
      `Order ID: #${order.order_id}`,
      `Status: ${order.order_status}`,
      `Date: ${formatDate(order.order_date)}`,
      `Address: ${order.delivery_address}`,
      `Payment: ${order.payment_method || "-"} (${order.payment_status || "-"})`,
    ].forEach((text) => {
      const p = document.createElement("p");
      p.textContent = text;
      meta.appendChild(p);
    });

    const list = document.createElement("div");
    list.className = "summary-items";
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "summary-item";
      const left = document.createElement("span");
      left.textContent = `${item.food_name} × ${item.quantity} (${formatCurrency(item.item_price)})`;
      const right = document.createElement("strong");
      right.textContent = formatCurrency(item.line_total);
      row.append(left, right);
      list.appendChild(row);
    });

    const totalRow = document.createElement("div");
    totalRow.className = "summary-row summary-total";
    totalRow.innerHTML = `<span>Total Amount</span><span>${formatCurrency(order.total_amount)}</span>`;

    orderModalContent.append(meta, list, totalRow);
  } catch (err) {
    orderModalContent.innerHTML = `<div class="status-banner error">${err.message}</div>`;
  }
}

// ==========================================
// 11. My Profile View
// ==========================================
async function openProfileView() {
  if (!getToken()) {
    openAuthModal("login");
    return;
  }

  switchView("profile");
  hideBanner(profileStatusEl);

  try {
    const data = await apiRequest("/auth/me");
    currentUser = data.user;
    saveAuthSession(getToken(), currentUser);
    updateNavAuthUI();

    profileNameInput.value = currentUser.name || "";
    profileEmailInput.value = currentUser.email || "";
    profilePhoneInput.value = currentUser.phone || "";
    profileRoleInput.value = currentUser.role || "customer";
  } catch (err) {
    showBanner(profileStatusEl, err.message, "error");
  }
}

profileForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideBanner(profileStatusEl);

  try {
    const data = await apiRequest(`/users/${currentUser.user_id}`, {
      method: "PUT",
      body: JSON.stringify({
        name: profileNameInput.value.trim(),
        phone: profilePhoneInput.value.trim(),
      }),
    });
    currentUser = data.user;
    saveAuthSession(getToken(), currentUser);
    updateNavAuthUI();
    showBanner(profileStatusEl, "Profile updated successfully.", "success");
  } catch (err) {
    showBanner(profileStatusEl, err.message, "error");
  }
});

// ==========================================
// 12. Global Event Listeners & Init
// ==========================================
let searchTimer = null;
searchInput.addEventListener("input", (e) => {
  searchQuery = e.target.value;
  if (homeView.classList.contains("hidden")) {
    switchView("home");
  }
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadFoodItems, 200);
});

resetFiltersBtn.addEventListener("click", () => {
  selectedCategoryId = "all";
  searchQuery = "";
  searchInput.value = "";
  renderCategories();
  loadFoodItems();
});

logoLink.addEventListener("click", (e) => {
  e.preventDefault();
  switchView("home");
});

navMenu.addEventListener("click", () => switchView("home"));
navAuthBtn.addEventListener("click", () => openAuthModal("login"));
navOrdersBtn.addEventListener("click", openMyOrders);
navProfileBtn.addEventListener("click", openProfileView);
navLogoutBtn.addEventListener("click", () => {
  clearAuthSession();
  currentUser = null;
  updateNavAuthUI();
  switchView("home");
});

openCartBtn.addEventListener("click", openCart);
closeCartBtn.addEventListener("click", closeCart);
cartOverlay.addEventListener("click", closeCart);
goToCheckoutBtn.addEventListener("click", openCheckoutView);

backToMenuBtn.addEventListener("click", () => switchView("home"));
ordersBackBtn.addEventListener("click", () => switchView("home"));
profileBackBtn.addEventListener("click", () => switchView("home"));
viewMyOrdersBtn.addEventListener("click", openMyOrders);
continueShoppingBtn.addEventListener("click", () => switchView("home"));

closeFoodModalBtn.addEventListener("click", closeFoodModal);
foodModalBackdrop.addEventListener("click", (e) => {
  if (e.target === foodModalBackdrop) closeFoodModal();
});
authModalBackdrop.addEventListener("click", (e) => {
  if (e.target === authModalBackdrop) closeAuthModal();
});
closeOrderModalBtn.addEventListener("click", () => orderModalBackdrop.classList.add("hidden"));
orderModalBackdrop.addEventListener("click", (e) => {
  if (e.target === orderModalBackdrop) orderModalBackdrop.classList.add("hidden");
});

// Initialize Customer App
updateNavAuthUI();
renderCart();
loadCategories();
loadFoodItems();
