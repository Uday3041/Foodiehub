const express = require("express");
const categoryController = require("../controllers/categoryController");
const { authenticateToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", categoryController.getAllCategories);
router.get("/:id", categoryController.getCategoryById);
router.post("/", authenticateToken, requireAdmin, categoryController.createCategory);
router.put("/:id", authenticateToken, requireAdmin, categoryController.updateCategory);
router.delete("/:id", authenticateToken, requireAdmin, categoryController.deleteCategory);

module.exports = router;
