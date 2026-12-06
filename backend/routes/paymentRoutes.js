const express = require("express");
const paymentController = require("../controllers/paymentController");
const { authenticateToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", authenticateToken, requireAdmin, paymentController.getAllPayments);
router.get("/:id", authenticateToken, paymentController.getPaymentById);
router.patch("/:id/status", authenticateToken, requireAdmin, paymentController.updatePaymentStatus);

module.exports = router;
