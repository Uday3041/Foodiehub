/**
 * Handles requests to undefined API routes.
 */
function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Centralized error-handling middleware for Express.
 */
function errorHandler(err, req, res, _next) {
  console.error("API Error:", err);

  // Handle common PostgreSQL constraint error codes cleanly
  if (err.code === "23505") {
    return res.status(409).json({ error: "A record with this unique value already exists." });
  }
  if (err.code === "23503") {
    return res.status(400).json({ error: "Referenced record does not exist (foreign key violation)." });
  }
  if (err.code === "22P02") {
    return res.status(400).json({ error: "Invalid input format for ID or numeric parameter." });
  }

  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message || "Internal server error.",
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
