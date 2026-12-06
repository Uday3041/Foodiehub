const assert = require("assert");
const jwt = require("jsonwebtoken");
const { pool, query } = require("./db");
const app = require("./server");

async function run() {
  const srv = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => srv.once("listening", resolve));
  const base = `http://127.0.0.1:${srv.address().port}/api`;

  const call = async (method, path, body, token) => {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(base + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };

  let testUserId = null;
  let testOrderId = null;
  let testCatId = null;
  let testFoodId = null;

  try {
    // 1. Health check
    const health = await call("GET", "/health");
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.database.connected, true);
    console.log("PASS GET /api/health");

    // 2. Public categories & food
    const cats = await call("GET", "/categories");
    assert.strictEqual(cats.status, 200);
    assert(cats.data.categories.length >= 5);
    console.log("PASS GET /api/categories");

    const foods = await call("GET", "/food");
    assert.strictEqual(foods.status, 200);
    assert(foods.data.food.length >= 7);

    const pizzaFilter = await call("GET", "/food?categoryId=1");
    assert.strictEqual(pizzaFilter.status, 200);
    assert(pizzaFilter.data.food.every((f) => Number(f.category_id) === 1));

    const searchFilter = await call("GET", "/food?search=biryani");
    assert.strictEqual(searchFilter.status, 200);
    assert(searchFilter.data.food.some((f) => f.food_name.includes("Biryani")));

    const menuView = await call("GET", "/food/menu-view");
    assert.strictEqual(menuView.status, 200);
    assert(menuView.data.menu.length >= 7);

    const singleFood = await call("GET", "/food/4");
    assert.strictEqual(singleFood.status, 200);
    assert.strictEqual(singleFood.data.food.food_name, "Margherita Pizza");
    console.log("PASS GET /api/food, filters, /menu-view, /:id");

    // 3. Customer register, login, profile
    const email = `e2e_${Date.now()}@foodiehub.com`;
    const reg = await call("POST", "/auth/register", {
      name: "E2E Student",
      email,
      password: "Password123",
      phone: "9988776655",
    });
    assert.strictEqual(reg.status, 201);
    assert(reg.data.token);
    testUserId = reg.data.user.user_id;
    const custToken = reg.data.token;

    const dupReg = await call("POST", "/auth/register", {
      name: "E2E Student",
      email,
      password: "Password123",
    });
    assert.strictEqual(dupReg.status, 409);

    const badLogin = await call("POST", "/auth/login", { email, password: "wrong" });
    assert.strictEqual(badLogin.status, 401);

    const goodLogin = await call("POST", "/auth/login", { email, password: "Password123" });
    assert.strictEqual(goodLogin.status, 200);

    const me = await call("GET", "/auth/me", undefined, custToken);
    assert.strictEqual(me.status, 200);
    assert.strictEqual(me.data.user.email, email);

    const updUser = await call(
      "PUT",
      `/users/${testUserId}`,
      { name: "E2E Updated", phone: "9123456789" },
      custToken
    );
    assert.strictEqual(updUser.status, 200);
    assert.strictEqual(updUser.data.user.name, "E2E Updated");
    console.log("PASS POST /api/auth/register, /login, GET /me, PUT /users/:id");

    // 4. Orders & Checkout transaction
    const unavailOrder = await call(
      "POST",
      "/orders",
      {
        delivery_address: "Hostel Block A",
        payment_method: "Cash on Delivery",
        items: [{ food_id: 7, quantity: 1 }],
      },
      custToken
    );
    assert.strictEqual(unavailOrder.status, 400);

    const placeOrder = await call(
      "POST",
      "/orders",
      {
        delivery_address: "Hostel Block A, Bengaluru",
        payment_method: "UPI",
        items: [
          { food_id: 4, quantity: 2 },
          { food_id: 3, quantity: 1 },
        ],
      },
      custToken
    );
    assert.strictEqual(placeOrder.status, 201);
    assert.strictEqual(Number(placeOrder.data.order.total_amount), 547);
    assert.strictEqual(placeOrder.data.payment.payment_status, "Paid");
    testOrderId = placeOrder.data.order.order_id;

    const myOrders = await call("GET", "/orders/my", undefined, custToken);
    assert.strictEqual(myOrders.status, 200);
    assert(myOrders.data.orders.some((o) => Number(o.order_id) === Number(testOrderId)));

    const orderDetail = await call("GET", `/orders/${testOrderId}`, undefined, custToken);
    assert.strictEqual(orderDetail.status, 200);
    assert.strictEqual(orderDetail.data.items.length, 2);

    const forbiddenAdmin = await call("GET", "/analytics/summary", undefined, custToken);
    assert.strictEqual(forbiddenAdmin.status, 403);
    console.log("PASS POST /api/orders, GET /my, /:id, RBAC 403");

    // 5. Admin APIs (using short-lived JWT for existing admin@foodiehub.com without altering DB password)
    const adminToken = jwt.sign(
      { user_id: 3, email: "admin@foodiehub.com", role: "admin" },
      process.env.JWT_SECRET,
      { expiresIn: "5m" }
    );

    const analytics = await call("GET", "/analytics/summary", undefined, adminToken);
    assert.strictEqual(analytics.status, 200);
    assert(analytics.data.summary.total_orders >= 2);
    assert(analytics.data.categoryBreakdown.length >= 1);
    assert(analytics.data.aboveAverageDishes.length >= 1);

    const allUsers = await call("GET", "/users", undefined, adminToken);
    assert.strictEqual(allUsers.status, 200);

    const allOrders = await call("GET", "/orders", undefined, adminToken);
    assert.strictEqual(allOrders.status, 200);

    const patchOrder = await call(
      "PATCH",
      `/orders/${testOrderId}/status`,
      { order_status: "Preparing" },
      adminToken
    );
    assert.strictEqual(patchOrder.status, 200);
    assert.strictEqual(patchOrder.data.order.order_status, "Preparing");

    const allPayments = await call("GET", "/payments", undefined, adminToken);
    assert.strictEqual(allPayments.status, 200);
    const payRow = allPayments.data.payments.find(
      (p) => Number(p.order_id) === Number(testOrderId)
    );
    assert(payRow);

    const patchPay = await call(
      "PATCH",
      `/payments/${payRow.payment_id}/status`,
      { payment_status: "Refunded" },
      adminToken
    );
    assert.strictEqual(patchPay.status, 200);
    assert.strictEqual(patchPay.data.payment.payment_status, "Refunded");

    // Category CRUD
    const newCat = await call(
      "POST",
      "/categories",
      { category_name: `TempCat_${Date.now()}`, description: "Temp desc" },
      adminToken
    );
    assert.strictEqual(newCat.status, 201);
    testCatId = newCat.data.category.category_id;

    const updCat = await call(
      "PUT",
      `/categories/${testCatId}`,
      { category_name: `TempCatUpd_${Date.now()}`, description: "Updated desc" },
      adminToken
    );
    assert.strictEqual(updCat.status, 200);

    // Food CRUD + availability
    const newFood = await call(
      "POST",
      "/food",
      {
        food_name: "Temp Dish",
        category_id: testCatId,
        price: 150,
        description: "Temp dish",
        is_available: true,
      },
      adminToken
    );
    assert.strictEqual(newFood.status, 201);
    testFoodId = newFood.data.food.food_id;

    const updFood = await call(
      "PUT",
      `/food/${testFoodId}`,
      {
        food_name: "Temp Dish Edited",
        category_id: testCatId,
        price: 175,
        description: "Edited",
        is_available: true,
      },
      adminToken
    );
    assert.strictEqual(updFood.status, 200);

    const toggleAvail = await call(
      "PATCH",
      `/food/${testFoodId}/availability`,
      { is_available: false },
      adminToken
    );
    assert.strictEqual(toggleAvail.status, 200);
    assert.strictEqual(toggleAvail.data.food.is_available, false);

    const delFood = await call("DELETE", `/food/${testFoodId}`, undefined, adminToken);
    assert.strictEqual(delFood.status, 200);
    testFoodId = null;

    const delCat = await call("DELETE", `/categories/${testCatId}`, undefined, adminToken);
    assert.strictEqual(delCat.status, 200);
    testCatId = null;

    console.log("PASS Admin CRUD, Order/Payment status, Analytics");
  } finally {
    if (testFoodId) await query("DELETE FROM food WHERE food_id = $1", [testFoodId]);
    if (testCatId) await query("DELETE FROM categories WHERE category_id = $1", [testCatId]);
    if (testOrderId) {
      await query("DELETE FROM payments WHERE order_id = $1", [testOrderId]);
      await query("DELETE FROM order_items WHERE order_id = $1", [testOrderId]);
      await query("DELETE FROM orders WHERE order_id = $1", [testOrderId]);
    }
    if (testUserId) await query("DELETE FROM users WHERE user_id = $1", [testUserId]);
    srv.close();
    await pool.end();
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
