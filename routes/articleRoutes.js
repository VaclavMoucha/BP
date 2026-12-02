const express = require("express");
const router = express.Router();
const requireAdmin = require("../middleware/requireAdmin");
const c = require("../controllers/articleController");

router.get("/", c.getAllArticles);
router.get("/:id", c.getArticleById);
router.post("/", requireAdmin, c.createArticle);
router.put("/:id", requireAdmin, c.updateArticle);
router.delete("/:id", requireAdmin, c.deleteArticle);

module.exports = router;