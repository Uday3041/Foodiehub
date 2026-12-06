const express = require("express");
const analyticsController = require("../controllers/analyticsController");
const { authenticateToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/summary", authenticateToken, requireAdmin, analyticsController.getDashboardSummary);

module.exports = router;
