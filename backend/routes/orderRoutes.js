const express = require("express");
const orderController = require("../controllers/orderController");
const { authenticateToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", authenticateToken, orderController.createOrder);
router.get("/my", authenticateToken, orderController.getMyOrders);
router.get("/", authenticateToken, requireAdmin, orderController.getAllOrders);
router.get("/:id", authenticateToken, orderController.getOrderById);
router.patch("/:id/status", authenticateToken, requireAdmin, orderController.updateOrderStatus);

module.exports = router;
