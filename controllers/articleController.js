const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Article = require("../models/Article");
const Image = require("../models/Image");

const uploadsDir = path.join(__dirname, "..", "uploads");

function sanitizeBlocks(blocks) {
  if (!Array.isArray(blocks)) return [];
  return blocks
    .filter((b) => b && (b.type === "text" || b.type === "image"))
    .map((b) => ({
      type: b.type,
      content: typeof b.content === "string" ? b.content : "",
    }));
}

function pickArticleData(body = {}) {
  return {
    title_cs: typeof body.title_cs === "string" ? body.title_cs : "",
    title_en: typeof body.title_en === "string" ? body.title_en : "",
    perex_cs: typeof body.perex_cs === "string" ? body.perex_cs : "",
    perex_en: typeof body.perex_en === "string" ? body.perex_en : "",
    blocks_cs: sanitizeBlocks(body.blocks_cs),
    blocks_en: sanitizeBlocks(body.blocks_en),
    img: typeof body.img === "string" ? body.img : "",
  };
}

function extractImageIds(article) {
  const urls = [];
  if (article?.img) urls.push(article.img);
  for (const block of [...(article?.blocks_cs || []), ...(article?.blocks_en || [])]) {
    if (block?.type === "image" && block.content) urls.push(block.content);
  }
  const ids = new Set();
  for (const url of urls) {
    const match = typeof url === "string" && url.match(/^\/api\/images\/([a-fA-F0-9]{24})$/);
    if (match) ids.add(match[1]);
  }
  return ids;
}

async function cleanupImages(imageIds) {
  if (!imageIds || imageIds.size === 0) return;
  const ids = Array.from(imageIds);
  const images = await Image.find({ _id: { $in: ids } });
  await Promise.all(
    images.map((img) =>
      fs.promises.unlink(path.join(uploadsDir, path.basename(img.filename))).catch(() => {}),
    ),
  );
  await Image.deleteMany({ _id: { $in: ids } });
}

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
    const data = pickArticleData(req.body);
    const article = await Article.create(data);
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
    const existing = await Article.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Článek nenalezen" });

    const data = pickArticleData(req.body);
    const article = await Article.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    });

    const oldIds = extractImageIds(existing);
    const newIds = extractImageIds(article);
    const removedIds = new Set([...oldIds].filter((id) => !newIds.has(id)));
    await cleanupImages(removedIds);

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

    await cleanupImages(extractImageIds(article));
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