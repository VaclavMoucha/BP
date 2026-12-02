const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const c = require("../controllers/authController");

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { success: false, message: "Příliš mnoho neúspěšných pokusů. Zkuste to za 15 minut." },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
});

router.post("/login", loginLimiter, c.login);
router.post("/logout", c.logout);

module.exports = router;