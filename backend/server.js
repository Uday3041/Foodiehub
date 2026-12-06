const path = require("path");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, ".env") });

const { testConnection } = require("./db");
const { notFoundHandler, errorHandler } = require("./middleware/errorMiddleware");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const foodRoutes = require("./routes/foodRoutes");
const orderRoutes = require("./routes/orderRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

// Allow requests from the Vite frontend (Vercel / localhost / 127.0.0.1)
const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

if (allowedOrigins.includes("http://localhost:5173") && !allowedOrigins.includes("http://127.0.0.1:5173")) {
  allowedOrigins.push("http://127.0.0.1:5173");
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);

// Parse incoming JSON request bodies
app.use(express.json());

// Health check & database connectivity test route
app.get("/api/health", async (req, res) => {
  try {
    const dbStatus = await testConnection();
    return res.json({
      status: "ok",
      service: "FoodieHub API",
      database: dbStatus,
    });
  } catch (err) {
    return res.status(500).json({
      status: "error",
      service: "FoodieHub API",
      error: err.message,
    });
  }
});

// Mount API routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/food", foodRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/analytics", analyticsRoutes);

// 404 and centralized error handlers
app.use(notFoundHandler);
app.use(errorHandler);

// Start server only when run directly (allows importing app in tests)
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`FoodieHub backend running on http://localhost:${PORT}`);
  });
}

module.exports = app;
