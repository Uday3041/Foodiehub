const jwt = require("jsonwebtoken");

/**
 * Verifies the Bearer JWT token from the Authorization header
 * and attaches the decoded user payload to req.user.
 */
function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith("Bearer ")
    ? authHeader.split(" ")[1]
    : null;

  if (!token) {
    return res.status(401).json({ error: "Access denied. Authentication token is missing." });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({ error: "Server configuration error: JWT_SECRET is not set." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { id, email, role }
    return next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired authentication token." });
  }
}

/**
 * Restricts route access to users with role === 'admin'.
 * Must be called after authenticateToken.
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ error: "Forbidden. Admin privileges are required." });
  }
  return next();
}

module.exports = {
  authenticateToken,
  requireAdmin,
};
