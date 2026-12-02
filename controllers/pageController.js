const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Article = require("../models/Article");

const htmlDir = path.join(__dirname, "../res/html");


function loadPartial(filePath) {
  return fs.readFileSync(path.join(htmlDir, filePath), "utf8");
}


function renderBlocks(blocks, fallbackContent) {
  if (blocks && blocks.length > 0) {
    return blocks
      .map((b) => {
        if (b.type === "text") return `<p class="article-block-text">${b.content}</p>`;
        if (b.type === "image") return `<img class="article-block-img" src="${b.content}" alt="" />`;
        return "";
      })
      .join("");
  }
  return fallbackContent ? `<p class="article-block-text">${fallbackContent}</p>` : "";
}


function renderPage(pageFile) {
  const header = loadPartial("header.html");
  const footer = loadPartial("footer.html");

  let html = fs.readFileSync(path.join(htmlDir, pageFile), "utf8");
  html = html.replace('<header id="header"></header>', `<header id="header">${header}</header>`);
  html = html.replace('<footer id="footer"></footer>', `<footer id="footer">${footer}</footer>`);

  return html;
}

function formatDate(date) {
  return new Date(date).toLocaleDateString("cs-CZ");
}


async function renderHome(req, res) {
  try {
    const articles = await Article.find().sort({ date: -1 });
    const articleListHTML =
      articles.length > 0
        ? articles
            .map(
              (a) => `
          <a href="/article/${a._id}" class="article-card">
            <img src="${a.img || "/img/placeholder.jpg"}" alt="${a.title_cs}" />
            <div class="article-info">
              <h2 data-cs="${a.title_cs}" data-en="${a.title_en}">${a.title_cs}</h2>
              <span class="article-date">${formatDate(a.date)}</span>
              <p data-cs="${a.perex_cs}" data-en="${a.perex_en}">${a.perex_cs}</p>
            </div>
          </a>
        `
            )
            .join("")
        : `<p data-cs="Žádné články zatím nejsou." data-en="No articles yet.">Žádné články zatím nejsou.</p>`;

    let html = renderPage("index.html");
    html = html.replace(
      /<div class="article-list">[\s\S]*?<\/div>/,
      `<div class="article-list">${articleListHTML}</div>`
    );
    res.send(html);
  } catch (err) {
    res.status(500).send("Chyba serveru");
  }
}


const staticPage = (pageFile) => (req, res) => {
  res.send(renderPage(pageFile));
};


function renderAdmin(req, res) {
  if (!req.session.admin) return res.redirect("/login");
  res.send(renderPage("admin.html"));
}


async function renderArticleDetail(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send(renderPage("404.html"));
    }

    const article = await Article.findById(req.params.id);
    if (!article) {
      return res.status(404).send(renderPage("404.html"));
    }

    const detailHTML = `
      <h1 data-cs="${article.title_cs}" data-en="${article.title_en}">${article.title_cs}</h1>
      <span class="article-date">${formatDate(article.date)}</span>
      <img src="${article.img || "/img/placeholder.jpg"}" alt="${article.title_cs}" />
      <div class="article-content">
        ${renderBlocks(article.blocks_cs, article.content_cs)}
      </div>
    `;

    let html = renderPage("article.html");
    html = html.replace(
      /<div class="article-detail">[\s\S]*?<\/div>/,
      `<div class="article-detail">${detailHTML}</div>`
    );
    res.send(html);
  } catch (err) {
    res.status(500).send("Chyba serveru");
  }
}

function sendRobots(req, res) {
  res.sendFile(path.join(__dirname, "../robots.txt"));
}

function sendSitemap(req, res) {
  res.sendFile(path.join(__dirname, "../sitemap.xml"));
}

function renderNotFound(req, res) {
  res.status(404).send(renderPage("404.html"));
}

module.exports = {
  renderHome,
  staticPage,
  renderAdmin,
  renderArticleDetail,
  sendRobots,
  sendSitemap,
  renderNotFound,
};