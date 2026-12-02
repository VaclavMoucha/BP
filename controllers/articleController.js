const mongoose = require("mongoose");
const Article = require("../models/Article");

async function getAllArticles(req, res) {
  try {
    const articles = await Article.find().sort({ date: -1 });
    res.json(articles);
  } catch (err) {
    res.status(500).json({ error: "Chyba serveru" });
  }
}


async function getArticleById(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Neplatné ID článku" });
    }
    const article = await Article.findById(req.params.id);
    if (!article) return res.status(404).json({ error: "Článek nenalezen" });
    res.json(article);
  } catch (err) {
    res.status(500).json({ error: "Chyba serveru" });
  }
}

async function createArticle(req, res) {
  try {
    const article = await Article.create(req.body);
    res.status(201).json(article);
  } catch (err) {
    if (err.name === "ValidationError") {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: "Chyba serveru" });
  }
}

async function updateArticle(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Neplatné ID článku" });
    }
    const article = await Article.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!article) return res.status(404).json({ error: "Článek nenalezen" });
    res.json(article);
  } catch (err) {
    if (err.name === "ValidationError") {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: "Chyba serveru" });
  }
}

async function deleteArticle(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Neplatné ID článku" });
    }
    const article = await Article.findByIdAndDelete(req.params.id);
    if (!article) return res.status(404).json({ error: "Článek nenalezen" });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Chyba serveru" });
  }
}

module.exports = {
  getAllArticles,
  getArticleById,
  createArticle,
  updateArticle,
  deleteArticle,
};