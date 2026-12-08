const express = require("express");
const router = express.Router();
const multer = require("multer");
const requireAdmin = require("../middleware/requireAdmin");
const c = require("../controllers/imageController");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    cb(null, Boolean(file.mimetype && file.mimetype.startsWith("image/")));
  },
});

router.post("/upload", requireAdmin, upload.single("img"), c.uploadImage);
router.get("/:id", c.getImageById);

module.exports = router;