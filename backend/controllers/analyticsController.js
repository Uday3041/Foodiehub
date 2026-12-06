const { query } = require("../db");

/**
 * GET /api/analytics/summary (Admin only)
 * Demonstrates DBMS concepts directly against PostgreSQL:
 * - Aggregate functions (COUNT, SUM, AVG)
 * - INNER JOIN & LEFT JOIN
 * - GROUP BY & HAVING
 * - Subqueries
 * - Views (food_menu, order_summary_view)
 */
async function getDashboardSummary(req, res, next) {
  try {
    // 1. Aggregate summary metrics
    const statsResult = await query(`
      SELECT
        (SELECT COUNT(*)::int FROM users WHERE role = 'customer') AS total_customers,
        (SELECT COUNT(*)::int FROM food) AS total_food_items,
        (SELECT COUNT(*)::int FROM orders) AS total_orders,
        (SELECT COALESCE(SUM(total_amount), 0)::numeric(10,2) FROM orders WHERE order_status <> 'Cancelled') AS total_revenue
    `);

    // 2. Category sales breakdown using LEFT JOIN, GROUP BY, and HAVING
    const categoryStatsResult = await query(`
      SELECT
        c.category_id,
        c.category_name,
        COUNT(DISTINCT f.food_id)::int AS dish_count,
        COALESCE(SUM(oi.quantity), 0)::int AS items_sold,
        COALESCE(SUM(oi.quantity * oi.item_price), 0)::numeric(10,2) AS category_revenue
      FROM categories c
      LEFT JOIN food f ON f.category_id = c.category_id
      LEFT JOIN order_items oi ON oi.food_id = f.food_id
      GROUP BY c.category_id, c.category_name
      HAVING COUNT(DISTINCT f.food_id) > 0
      ORDER BY category_revenue DESC, c.category_id ASC
    `);

    // 3. Dishes priced above average price (Subquery demonstration)
    const premiumDishesResult = await query(`
      SELECT f.food_id, f.food_name, f.price, c.category_name
      FROM food f
      INNER JOIN categories c ON f.category_id = c.category_id
      WHERE f.price > (SELECT COALESCE(AVG(price), 0) FROM food)
      ORDER BY f.price DESC
    `);

    // 4. Read from PostgreSQL VIEW `food_menu`
    const menuViewResult = await query(`
      SELECT COUNT(*)::int AS total_view_rows FROM food_menu
    `);

    return res.json({
      summary: statsResult.rows[0],
      categoryBreakdown: categoryStatsResult.rows,
      aboveAverageDishes: premiumDishesResult.rows,
      foodMenuViewCount: menuViewResult.rows[0].total_view_rows,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboardSummary,
};
