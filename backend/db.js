const path = require("path");
const { Pool } = require("pg");
const dotenv = require("dotenv");

// Always load environment variables from backend/.env regardless of cwd
dotenv.config({ path: path.resolve(__dirname, ".env") });

if (!process.env.DATABASE_URL) {
  console.warn(
    "Warning: DATABASE_URL is not set in backend/.env. Database queries will fail until configured."
  );
}

// Create a PostgreSQL connection pool for Supabase
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL
    ? { rejectUnauthorized: false }
    : false,
});

// Helper function for running parameterized SQL queries safely ($1, $2, ...)
async function query(text, params = []) {
  return pool.query(text, params);
}

// Verify database connectivity and check for the 6 expected tables
async function testConnection() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing in backend/.env");
  }

  const timeResult = await pool.query("SELECT NOW() AS server_time");
  const expectedTables = [
    "users",
    "categories",
    "food",
    "orders",
    "order_items",
    "payments",
  ];

  const tablesResult = await pool.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name = ANY($1::text[])
     ORDER BY table_name`,
    [expectedTables]
  );

  const foundTables = tablesResult.rows.map((row) => row.table_name);
  const missingTables = expectedTables.filter((t) => !foundTables.includes(t));

  console.log("Connected to Supabase PostgreSQL at:", timeResult.rows[0].server_time);
  console.log("Found tables:", foundTables.join(", ") || "None");
  if (missingTables.length > 0) {
    console.warn("Missing expected tables:", missingTables.join(", "));
  }

  return {
    connected: true,
    serverTime: timeResult.rows[0].server_time,
    foundTables,
    missingTables,
  };
}

module.exports = {
  pool,
  query,
  testConnection,
};
