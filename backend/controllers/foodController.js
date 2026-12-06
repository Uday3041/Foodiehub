const { query } = require("../db");

/**
 * GET /api/food
 * Lists food items joined with their category name (INNER JOIN).
 * Supports optional query params: ?categoryId=...&search=...&availableOnly=true
 */
async function getAllFood(req, res, next) {
  try {
    const { categoryId, search, availableOnly } = req.query;
    const conditions = [];
    const params = [];

    if (categoryId && categoryId !== "all") {
      params.push(categoryId);
      conditions.push(`f.category_id = $${params.length}`);
    }

    if (availableOnly === "true") {
      conditions.push("f.is_available = true");
    }

    if (search && String(search).trim() !== "") {
      params.push(`%${String(search).trim()}%`);
      const idx = params.length;
      conditions.push(
        `(f.food_name ILIKE $${idx} OR COALESCE(f.description, '') ILIKE $${idx} OR c.category_name ILIKE $${idx})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const result = await query(
      `SELECT
         f.food_id,
         f.category_id,
         f.food_name,
         f.description,
         f.price,
         f.image_url,
         f.is_available,
         f.created_at,
         c.category_name
       FROM food f
       INNER JOIN categories c ON f.category_id = c.category_id
       ${whereClause}
       ORDER BY f.food_id ASC`,
      params
    );

    return res.json({ food: result.rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/food/menu-view
 * Fetches food menu directly from the existing PostgreSQL VIEW `food_menu`.
 */
async function getFoodMenuView(req, res, next) {
  try {
    const result = await query("SELECT * FROM food_menu ORDER BY food_id ASC");
    return res.json({ menu: result.rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/food/:id
 * Fetches a single food item with its category details.
 */
async function getFoodById(req, res, next) {
  try {
    const result = await query(
      `SELECT
         f.food_id,
         f.category_id,
         f.food_name,
         f.description,
         f.price,
         f.image_url,
         f.is_available,
         f.created_at,
         c.category_name
       FROM food f
       INNER JOIN categories c ON f.category_id = c.category_id
       WHERE f.food_id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Food item not found." });
    }

    return res.json({ food: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/food (Admin only)
 * Adds a new food item.
 */
async function createFood(req, res, next) {
  try {
    const { food_name, description, price, image_url, category_id, is_available } = req.body;

    if (!food_name || String(food_name).trim() === "") {
      return res.status(400).json({ error: "Food name is required." });
    }

    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      return res.status(400).json({ error: "Price must be a valid number greater than 0." });
    }

    if (!category_id) {
      return res.status(400).json({ error: "Category ID is required." });
    }

    const result = await query(
      `INSERT INTO food (category_id, food_name, description, price, image_url, is_available)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING food_id, category_id, food_name, description, price, image_url, is_available, created_at`,
      [
        category_id,
        String(food_name).trim(),
        description ? String(description).trim() : null,
        numericPrice.toFixed(2),
        image_url ? String(image_url).trim() : "",
        typeof is_available === "boolean" ? is_available : true,
      ]
    );

    return res.status(201).json({
      message: "Food item created.",
      food: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/food/:id (Admin only)
 * Updates an existing food item.
 */
async function updateFood(req, res, next) {
  try {
    const { food_name, description, price, image_url, category_id, is_available } = req.body;

    if (!food_name || String(food_name).trim() === "") {
      return res.status(400).json({ error: "Food name is required." });
    }

    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      return res.status(400).json({ error: "Price must be a valid number greater than 0." });
    }

    if (!category_id) {
      return res.status(400).json({ error: "Category ID is required." });
    }

    const result = await query(
      `UPDATE food
       SET category_id = $1,
           food_name = $2,
           description = $3,
           price = $4,
           image_url = $5,
           is_available = $6
       WHERE food_id = $7
       RETURNING food_id, category_id, food_name, description, price, image_url, is_available, created_at`,
      [
        category_id,
        String(food_name).trim(),
        description ? String(description).trim() : null,
        numericPrice.toFixed(2),
        image_url ? String(image_url).trim() : "",
        typeof is_available === "boolean" ? is_available : true,
        req.params.id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Food item not found." });
    }

    return res.json({
      message: "Food item updated.",
      food: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/food/:id/availability (Admin only)
 * Quickly toggles food availability (is_available).
 */
async function toggleFoodAvailability(req, res, next) {
  try {
    const { is_available } = req.body;
    if (typeof is_available !== "boolean") {
      return res.status(400).json({ error: "is_available must be a boolean." });
    }

    const result = await query(
      `UPDATE food
       SET is_available = $1
       WHERE food_id = $2
       RETURNING food_id, food_name, is_available`,
      [is_available, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Food item not found." });
    }

    return res.json({
      message: "Availability updated.",
      food: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/food/:id (Admin only)
 * Deletes a food item.
 */
async function deleteFood(req, res, next) {
  try {
    const result = await query(
      "DELETE FROM food WHERE food_id = $1 RETURNING food_id, food_name",
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Food item not found." });
    }

    return res.json({
      message: "Food item deleted.",
      food: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAllFood,
  getFoodMenuView,
  getFoodById,
  createFood,
  updateFood,
  toggleFoodAvailability,
  deleteFood,
};
