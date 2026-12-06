const express = require("express");
const foodController = require("../controllers/foodController");
const { authenticateToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", foodController.getAllFood);
router.get("/menu-view", foodController.getFoodMenuView);
router.get("/:id", foodController.getFoodById);
router.post("/", authenticateToken, requireAdmin, foodController.createFood);
router.put("/:id", authenticateToken, requireAdmin, foodController.updateFood);
router.patch("/:id/availability", authenticateToken, requireAdmin, foodController.toggleFoodAvailability);
router.delete("/:id", authenticateToken, requireAdmin, foodController.deleteFood);

module.exports = router;
