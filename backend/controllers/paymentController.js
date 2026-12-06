const { query } = require("../db");

const ALLOWED_PAYMENT_STATUSES = ["Pending", "Paid", "Failed", "Refunded"];

/**
 * GET /api/payments (Admin only)
 * Lists all payments joined with order and customer info.
 */
async function getAllPayments(req, res, next) {
  try {
    const result = await query(
      `SELECT
         p.payment_id,
         p.order_id,
         p.amount,
         p.payment_method,
         p.payment_status,
         p.payment_date,
         o.order_status,
         u.name AS customer_name,
         u.email AS customer_email
       FROM payments p
       INNER JOIN orders o ON p.order_id = o.order_id
       INNER JOIN users u ON o.user_id = u.user_id
       ORDER BY p.payment_date DESC`
    );

    return res.json({ payments: result.rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/payments/:id (Owner or Admin)
 * Fetches a single payment record.
 */
async function getPaymentById(req, res, next) {
  try {
    const result = await query(
      `SELECT
         p.payment_id,
         p.order_id,
         p.amount,
         p.payment_method,
         p.payment_status,
         p.payment_date,
         o.user_id
       FROM payments p
       INNER JOIN orders o ON p.order_id = o.order_id
       WHERE p.payment_id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Payment not found." });
    }

    const payment = result.rows[0];
    if (String(payment.user_id) !== String(req.user.user_id) && req.user.role !== "admin") {
      return res.status(403).json({ error: "Access denied." });
    }

    return res.json({ payment });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/payments/:id/status (Admin only)
 * Updates a payment's status (Pending, Paid, Failed, Refunded).
 */
async function updatePaymentStatus(req, res, next) {
  try {
    const { payment_status } = req.body;
    if (!payment_status || !ALLOWED_PAYMENT_STATUSES.includes(payment_status)) {
      return res.status(400).json({
        error: `payment_status must be one of: ${ALLOWED_PAYMENT_STATUSES.join(", ")}`,
      });
    }

    const result = await query(
      `UPDATE payments
       SET payment_status = $1
       WHERE payment_id = $2
       RETURNING payment_id, order_id, amount, payment_method, payment_status, payment_date`,
      [payment_status, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Payment not found." });
    }

    return res.json({
      message: "Payment status updated.",
      payment: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAllPayments,
  getPaymentById,
  updatePaymentStatus,
};
