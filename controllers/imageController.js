const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const sharp = require("sharp");
const Image = require("../models/Image");

const uploadsDir = path.join(__dirname, "..", "res", "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });


async function uploadImage(req, res) {
  try {
    if (!req.file) return res.status(400).json({ error: "Žádný soubor" });

    const resizedBuffer = await sharp(req.file.buffer)
      .autoOrient()
      .resize({ width: 1200, withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();

    const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}.webp`;
    await fs.promises.writeFile(path.join(uploadsDir, filename), resizedBuffer);

    const image = await Image.create({
      filename,
      path: "uploads/" + filename,
      contentType: "image/webp",
    });

    res.status(201).json({ url: "/api/images/" + image._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Chyba serveru: " + err.message });
  }
}


async function getImageById(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Neplatné ID obrázku" });
    }

    const image = await Image.findById(req.params.id);
    if (!image) return res.status(404).json({ error: "Obrázek nenalezen" });

    res.sendFile(path.join(uploadsDir, image.filename), (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: "Soubor obrázku nebyl nalezen" });
      }
    });
  } catch (err) {
    res.status(500).json({ error: "Chyba serveru" });
  }
}

module.exports = { uploadImage, getImageById };