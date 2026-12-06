const { query } = require("../db");

/**
 * GET /api/users (Admin only)
 * Lists all users with their total order count and total spending using LEFT JOIN + GROUP BY.
 */
async function getAllUsers(req, res, next) {
  try {
    const result = await query(
      `SELECT
         u.user_id,
         u.name,
         u.email,
         u.phone,
         u.role,
         u.created_at,
         COUNT(o.order_id)::int AS total_orders,
         COALESCE(SUM(o.total_amount), 0)::numeric(10,2) AS total_spent
       FROM users u
       LEFT JOIN orders o ON o.user_id = u.user_id
       GROUP BY u.user_id
       ORDER BY u.created_at DESC`
    );

    return res.json({ users: result.rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/users/:id
 * Returns a single user profile (allowed for the user themselves or an admin).
 */
async function getUserById(req, res, next) {
  try {
    const userId = req.params.id;
    if (String(req.user.user_id) !== String(userId) && req.user.role !== "admin") {
      return res.status(403).json({ error: "Access denied." });
    }

    const result = await query(
      `SELECT user_id, name, email, phone, role, created_at
       FROM users
       WHERE user_id = $1`,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "User not found." });
    }

    return res.json({ user: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/users/:id
 * Updates a user's basic profile fields (name, phone).
 */
async function updateUser(req, res, next) {
  try {
    const userId = req.params.id;
    if (String(req.user.user_id) !== String(userId) && req.user.role !== "admin") {
      return res.status(403).json({ error: "Access denied." });
    }

    const { name, phone } = req.body;
    if (!name || String(name).trim() === "") {
      return res.status(400).json({ error: "Name cannot be empty." });
    }

    const result = await query(
      `UPDATE users
       SET name = $1,
           phone = $2
       WHERE user_id = $3
       RETURNING user_id, name, email, phone, role, created_at`,
      [
        String(name).trim(),
        phone ? String(phone).trim() : null,
        userId,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "User not found." });
    }

    return res.json({ message: "Profile updated.", user: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/users/:id (Admin only)
 * Deletes a user record (preventing an admin from deleting themselves).
 */
async function deleteUser(req, res, next) {
  try {
    const userId = req.params.id;
    if (String(req.user.user_id) === String(userId)) {
      return res.status(400).json({ error: "You cannot delete your own admin account." });
    }

    const result = await query(
      "DELETE FROM users WHERE user_id = $1 RETURNING user_id, name, email",
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "User not found." });
    }

    return res.json({ message: "User deleted.", user: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser,
};
