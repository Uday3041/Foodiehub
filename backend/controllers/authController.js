const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { query } = require("../db");

const SALT_ROUNDS = 10;

function signToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured in backend/.env");
  }
  return jwt.sign(
    { user_id: user.user_id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

/**
 * POST /api/auth/register
 * Registers a new customer account with a bcrypt-hashed password.
 */
async function register(req, res, next) {
  try {
    const { name, email, password, phone } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        error: "Name, email, and password are required.",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        error: "Password must be at least 6 characters long.",
      });
    }

    const existing = await query(
      "SELECT user_id FROM users WHERE LOWER(email) = $1",
      [normalizedEmail]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    // Hash password securely using bcrypt before saving to PostgreSQL
    const hashedPassword = await bcrypt.hash(String(password), SALT_ROUNDS);

    // Always force role = 'customer' on public registration
    const result = await query(
      `INSERT INTO users (name, email, password, phone, role)
       VALUES ($1, $2, $3, $4, 'customer')
       RETURNING user_id, name, email, phone, role, created_at`,
      [
        String(name).trim(),
        normalizedEmail,
        hashedPassword,
        phone ? String(phone).trim() : null,
      ]
    );

    const user = result.rows[0];
    const token = signToken(user);

    return res.status(201).json({
      message: "Registration successful.",
      token,
      user,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/login
 * Authenticates an existing customer or admin using bcrypt and returns a JWT.
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    const result = await query(
      `SELECT user_id, name, email, password, phone, role, created_at
       FROM users
       WHERE LOWER(email) = $1`,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const userRecord = result.rows[0];

    // Ensure password stored in DB is a real bcrypt hash
    if (!userRecord.password || !userRecord.password.startsWith("$2")) {
      return res.status(401).json({
        error: "This account password is not hashed with bcrypt yet. Please register a new account or update the password hash.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      String(password),
      userRecord.password
    );

    if (!passwordMatches) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = {
      user_id: userRecord.user_id,
      name: userRecord.name,
      email: userRecord.email,
      phone: userRecord.phone,
      role: userRecord.role,
      created_at: userRecord.created_at,
    };

    const token = signToken(user);

    return res.json({
      message: "Login successful.",
      token,
      user,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/auth/me
 * Returns the logged-in user's profile.
 */
async function getProfile(req, res, next) {
  try {
    const result = await query(
      `SELECT user_id, name, email, phone, role, created_at
       FROM users
       WHERE user_id = $1`,
      [req.user.user_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "User not found." });
    }

    return res.json({ user: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  getProfile,
};
