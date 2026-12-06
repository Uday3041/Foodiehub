const { pool, query } = require("../db");

const ALLOWED_ORDER_STATUSES = [
  "Placed",
  "Preparing",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];

const ALLOWED_PAYMENT_METHODS = [
  "Cash on Delivery",
  "UPI",
  "Credit / Debit Card",
];

/**
 * POST /api/orders (Authenticated user)
 * Places an order inside a PostgreSQL transaction:
 * 1. Verifies each food item & its real DB price
 * 2. Inserts row into `orders`
 * 3. Inserts line items into `order_items` (many-to-many junction table)
 * 4. Inserts payment record into `payments`
 */
async function createOrder(req, res, next) {
  const { items, delivery_address, payment_method } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Order must include at least one food item." });
  }

  if (!delivery_address || String(delivery_address).trim() === "") {
    return res.status(400).json({ error: "Delivery address is required." });
  }

  const chosenMethod = payment_method || "Cash on Delivery";
  if (!ALLOWED_PAYMENT_METHODS.includes(chosenMethod)) {
    return res.status(400).json({ error: "Invalid payment method selected." });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Fetch authoritative food prices from PostgreSQL
    const foodIds = items.map((item) => Number(item.food_id));
    const foodResult = await client.query(
      "SELECT food_id, food_name, price, is_available FROM food WHERE food_id = ANY($1::bigint[])",
      [foodIds]
    );

    const foodMap = new Map(foodResult.rows.map((f) => [String(f.food_id), f]));

    let totalAmount = 0;
    const validatedItems = [];

    for (const item of items) {
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty <= 0) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Each item quantity must be a positive integer." });
      }

      const foodRow = foodMap.get(String(item.food_id));
      if (!foodRow) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: `Food item ${item.food_id} does not exist.` });
      }

      if (foodRow.is_available === false) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: `${foodRow.food_name} is currently unavailable.` });
      }

      const itemPrice = Number(foodRow.price);
      totalAmount += itemPrice * qty;

      validatedItems.push({
        food_id: foodRow.food_id,
        food_name: foodRow.food_name,
        quantity: qty,
        item_price: itemPrice,
      });
    }

    // 1. Insert into orders
    const orderResult = await client.query(
      `INSERT INTO orders (user_id, total_amount, order_status, delivery_address)
       VALUES ($1, $2, 'Placed', $3)
       RETURNING order_id, user_id, order_date, total_amount, order_status, delivery_address`,
      [req.user.user_id, totalAmount.toFixed(2), String(delivery_address).trim()]
    );
    const order = orderResult.rows[0];

    // 2. Insert each item into order_items
    for (const item of validatedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, food_id, quantity, item_price)
         VALUES ($1, $2, $3, $4)`,
        [order.order_id, item.food_id, item.quantity, item.item_price.toFixed(2)]
      );
    }

    // 3. Insert payment record into payments
    const paymentStatus = chosenMethod === "Cash on Delivery" ? "Pending" : "Paid";
    const paymentResult = await client.query(
      `INSERT INTO payments (order_id, payment_method, payment_status, amount)
       VALUES ($1, $2, $3, $4)
       RETURNING payment_id, order_id, payment_method, payment_status, payment_date, amount`,
      [order.order_id, chosenMethod, paymentStatus, totalAmount.toFixed(2)]
    );

    await client.query("COMMIT");

    return res.status(201).json({
      message: "Order placed successfully.",
      order,
      items: validatedItems,
      payment: paymentResult.rows[0],
    });
  } catch (err) {
    await client.query("ROLLBACK");
    return next(err);
  } finally {
    client.release();
  }
}

/**
 * GET /api/orders/my (Authenticated user)
 * Returns the logged-in user's orders with item count and payment status.
 */
async function getMyOrders(req, res, next) {
  try {
    const result = await query(
      `SELECT
         o.order_id,
         o.order_date,
         o.total_amount,
         o.order_status,
         o.delivery_address,
         p.payment_method,
         p.payment_status,
         COALESCE(SUM(oi.quantity), 0)::int AS item_count
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.order_id
       LEFT JOIN order_items oi ON oi.order_id = o.order_id
       WHERE o.user_id = $1
       GROUP BY o.order_id, p.payment_method, p.payment_status
       ORDER BY o.order_date DESC`,
      [req.user.user_id]
    );

    return res.json({ orders: result.rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/orders (Admin only)
 * Returns all orders joined with customer details and payment info.
 */
async function getAllOrders(req, res, next) {
  try {
    const result = await query(
      `SELECT
         o.order_id,
         o.user_id,
         u.name AS customer_name,
         u.email AS customer_email,
         o.order_date,
         o.total_amount,
         o.order_status,
         o.delivery_address,
         p.payment_method,
         p.payment_status,
         COALESCE(SUM(oi.quantity), 0)::int AS item_count
       FROM orders o
       INNER JOIN users u ON o.user_id = u.user_id
       LEFT JOIN payments p ON p.order_id = o.order_id
       LEFT JOIN order_items oi ON oi.order_id = o.order_id
       GROUP BY o.order_id, u.name, u.email, p.payment_method, p.payment_status
       ORDER BY o.order_date DESC`
    );

    return res.json({ orders: result.rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/orders/:id (Order owner or Admin)
 * Returns an order along with its line items from order_items + food.
 */
async function getOrderById(req, res, next) {
  try {
    const orderResult = await query(
      `SELECT
         o.order_id,
         o.user_id,
         u.name AS customer_name,
         u.email AS customer_email,
         u.phone AS customer_phone,
         o.order_date,
         o.total_amount,
         o.order_status,
         o.delivery_address,
         p.payment_id,
         p.payment_method,
         p.payment_status,
         p.payment_date
       FROM orders o
       INNER JOIN users u ON o.user_id = u.user_id
       LEFT JOIN payments p ON p.order_id = o.order_id
       WHERE o.order_id = $1`,
      [req.params.id]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: "Order not found." });
    }

    const order = orderResult.rows[0];
    if (String(order.user_id) !== String(req.user.user_id) && req.user.role !== "admin") {
      return res.status(403).json({ error: "Access denied." });
    }

    const itemsResult = await query(
      `SELECT
         oi.order_item_id,
         oi.food_id,
         f.food_name,
         f.image_url,
         oi.quantity,
         oi.item_price,
         (oi.quantity * oi.item_price)::numeric(10,2) AS line_total
       FROM order_items oi
       INNER JOIN food f ON oi.food_id = f.food_id
       WHERE oi.order_id = $1
       ORDER BY oi.order_item_id ASC`,
      [req.params.id]
    );

    return res.json({
      order,
      items: itemsResult.rows,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/orders/:id/status (Admin only)
 * Updates the delivery status of an order.
 */
async function updateOrderStatus(req, res, next) {
  try {
    const { order_status } = req.body;
    if (!order_status || !ALLOWED_ORDER_STATUSES.includes(order_status)) {
      return res.status(400).json({
        error: `order_status must be one of: ${ALLOWED_ORDER_STATUSES.join(", ")}`,
      });
    }

    const result = await query(
      `UPDATE orders
       SET order_status = $1
       WHERE order_id = $2
       RETURNING order_id, user_id, order_date, total_amount, order_status, delivery_address`,
      [order_status, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Order not found." });
    }

    return res.json({
      message: "Order status updated.",
      order: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
};
