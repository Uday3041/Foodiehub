const { pool } = require("./db");

/**
 * Utility script to inspect the existing Supabase PostgreSQL tables,
 * columns, primary keys, and foreign keys without modifying any data.
 * Run with: node inspectSchema.js
 */
async function inspectSchema() {
  const targetTables = [
    "users",
    "categories",
    "food",
    "orders",
    "order_items",
    "payments",
  ];

  try {
    const columnsResult = await pool.query(
      `SELECT table_name, column_name, data_type, is_nullable, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])
       ORDER BY table_name, ordinal_position`,
      [targetTables]
    );

    const constraintsResult = await pool.query(
      `SELECT
         tc.table_name,
         tc.constraint_type,
         kcu.column_name,
         ccu.table_name AS foreign_table_name,
         ccu.column_name AS foreign_column_name
       FROM information_schema.table_constraints AS tc
       JOIN information_schema.key_column_usage AS kcu
         ON tc.constraint_name = kcu.constraint_name
         AND tc.table_schema = kcu.table_schema
       LEFT JOIN information_schema.constraint_column_usage AS ccu
         ON ccu.constraint_name = tc.constraint_name
         AND ccu.table_schema = tc.table_schema
       WHERE tc.table_schema = 'public'
         AND tc.table_name = ANY($1::text[])
         AND tc.constraint_type IN ('PRIMARY KEY', 'FOREIGN KEY', 'UNIQUE')
       ORDER BY tc.table_name, tc.constraint_type`,
      [targetTables]
    );

    console.log("=== COLUMNS ===");
    console.table(columnsResult.rows);

    console.log("=== CONSTRAINTS (PK / FK / UNIQUE) ===");
    console.table(constraintsResult.rows);
  } catch (error) {
    console.error("Schema inspection failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

inspectSchema();
