const { query } = require("../db");

/**
 * GET /api/categories
 * Lists all categories along with the number of dishes in each category.
 */
async function getAllCategories(req, res, next) {
  try {
    const result = await query(
      `SELECT
         c.category_id,
         c.category_name,
         c.description,
         c.created_at,
         COUNT(f.food_id)::int AS food_count
       FROM categories c
       LEFT JOIN food f ON f.category_id = c.category_id
       GROUP BY c.category_id
       ORDER BY c.category_id ASC`
    );

    return res.json({ categories: result.rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/categories/:id
 * Fetches a single category by ID.
 */
async function getCategoryById(req, res, next) {
  try {
    const result = await query(
      "SELECT category_id, category_name, description, created_at FROM categories WHERE category_id = $1",
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Category not found." });
    }

    return res.json({ category: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/categories (Admin only)
 * Creates a new food category.
 */
async function createCategory(req, res, next) {
  try {
    const { category_name, description } = req.body;
    if (!category_name || String(category_name).trim() === "") {
      return res.status(400).json({ error: "Category name is required." });
    }

    const result = await query(
      `INSERT INTO categories (category_name, description)
       VALUES ($1, $2)
       RETURNING category_id, category_name, description, created_at`,
      [String(category_name).trim(), description ? String(description).trim() : null]
    );

    return res.status(201).json({
      message: "Category created.",
      category: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/categories/:id (Admin only)
 * Updates an existing food category.
 */
async function updateCategory(req, res, next) {
  try {
    const { category_name, description } = req.body;
    if (!category_name || String(category_name).trim() === "") {
      return res.status(400).json({ error: "Category name is required." });
    }

    const result = await query(
      `UPDATE categories
       SET category_name = $1,
           description = $2
       WHERE category_id = $3
       RETURNING category_id, category_name, description, created_at`,
      [
        String(category_name).trim(),
        description ? String(description).trim() : null,
        req.params.id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Category not found." });
    }

    return res.json({
      message: "Category updated.",
      category: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/categories/:id (Admin only)
 * Deletes a category if no food items reference it.
 */
async function deleteCategory(req, res, next) {
  try {
    const result = await query(
      "DELETE FROM categories WHERE category_id = $1 RETURNING category_id, category_name",
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Category not found." });
    }

    return res.json({
      message: "Category deleted.",
      category: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAllCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
};
