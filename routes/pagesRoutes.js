const express = require("express");
const router = express.Router();
const c = require("../controllers/pageController");

router.get("/", c.renderHome);
router.get("/about", c.staticPage("about.html"));
router.get("/contacts", c.staticPage("contacts.html"));
router.get("/partners", c.staticPage("partners.html"));
router.get("/login", c.staticPage("login.html"));
router.get("/propose-project", c.staticPage("propose-project.html"));
router.get("/training", c.staticPage("training.html"));
router.get("/battery", c.staticPage("battery.html"));
router.get("/admin", c.renderAdmin);
router.get("/article/:id", c.renderArticleDetail);
router.get("/robots.txt", c.sendRobots);
router.get("/sitemap.xml", c.sendSitemap);
router.use(c.renderNotFound);

module.exports = router;