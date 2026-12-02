const express = require("express");
const multer = require("multer");
const requireAdmin = require("../middleware/requireAdmin");
const c = require("../controllers/batteryTestController.js");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 50 },
  fileFilter: (req, file, cb) => cb(null, /\.xlsx$/i.test(file.originalname)),
});

router.get("/batteries", c.listBatteries);
router.get("/chart-data", c.getChartData);

router.post("/batteries", requireAdmin, c.createBattery);
router.put("/batteries/:id", requireAdmin, c.updateBattery);
router.delete("/batteries/:id", requireAdmin, c.deleteBattery);
router.post("/tests", requireAdmin, c.createTest);
router.put("/tests/:id", requireAdmin, c.updateTest);
router.delete("/tests/:id", requireAdmin, c.deleteTest);
router.post("/upload", requireAdmin, upload.array("files", 50), c.uploadFiles);

module.exports = router;