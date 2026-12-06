const readline = require("readline");
const bcrypt = require("bcrypt");
const { pool, query } = require("./db");

const ADMIN_EMAIL = "admin@foodiehub.com";
const SALT_ROUNDS = 10;

function promptHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

/**
 * Securely initializes or updates the bcrypt-hashed password
 * for the existing admin@foodiehub.com account without altering other rows.
 *
 * Usage:
 *   node initAdminPassword.js
 * Or via environment variable:
 *   ADMIN_NEW_PASSWORD="YourStrongPassword" node initAdminPassword.js
 */
async function main() {
  try {
    const existing = await query(
      "SELECT user_id, name, email, role FROM users WHERE LOWER(email) = $1",
      [ADMIN_EMAIL]
    );

    if (existing.rows.length === 0) {
      console.error(`Admin account ${ADMIN_EMAIL} was not found in the users table.`);
      process.exitCode = 1;
      return;
    }

    const admin = existing.rows[0];
    if (admin.role !== "admin") {
      console.error(`User ${ADMIN_EMAIL} does not have role = 'admin'. Aborting.`);
      process.exitCode = 1;
      return;
    }

    let chosenPassword = process.env.ADMIN_NEW_PASSWORD;
    if (!chosenPassword) {
      chosenPassword = await promptHidden(
        `Enter new password for ${ADMIN_EMAIL} (min 6 chars): `
      );
    }

    if (!chosenPassword || String(chosenPassword).trim().length < 6) {
      console.error("Password must be at least 6 characters long.");
      process.exitCode = 1;
      return;
    }

    const hashedPassword = await bcrypt.hash(String(chosenPassword), SALT_ROUNDS);

    await query(
      "UPDATE users SET password = $1 WHERE user_id = $2",
      [hashedPassword, admin.user_id]
    );

    console.log(`Password updated with bcrypt hash for ${admin.email} (user_id=${admin.user_id}).`);
  } catch (err) {
    console.error("Failed to initialize admin password:", err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
