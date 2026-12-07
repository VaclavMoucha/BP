const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Article = require("../models/Article");

const htmlDir = path.join(__dirname, "../res/html");
const BASE_URL = "https://lbse.fm.tul.cz";
const STATIC_SITEMAP_PATHS = [
  "/",
  "/about",
  "/partners",
  "/propose-project",
  "/contacts",
  "/battery",
];

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shorten(text = "", max = 155) {
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}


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

    const siteName = "Laboratoř bateriových systémů a emobility";
    const safeTitle = escapeHtml(article.title_cs || "Článek");
    const safeDesc = escapeHtml(shorten(article.perex_cs || "Články a novinky z laboratoře bateriových systémů a emobility při TUL."));
    const articleUrl = `${BASE_URL}/article/${article._id}`;
    const rawImg = article.img || "/img/hero.webp";
    const imageUrl = rawImg.startsWith("http") ? rawImg : `${BASE_URL}${rawImg.startsWith("/") ? "" : "/"}${rawImg}`;
    const safeImageUrl = escapeHtml(imageUrl);

    const jsonLd = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Article",
      headline: article.title_cs || "",
      description: shorten(article.perex_cs || ""),
      image: imageUrl,
      datePublished: article.date ? new Date(article.date).toISOString() : undefined,
      mainEntityOfPage: articleUrl,
      publisher: {
        "@type": "Organization",
        name: siteName,
        url: BASE_URL,
      },
    }).replace(/</g, "\\u003c");

    let html = renderPage("article.html");
    html = html
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${safeTitle} | ${siteName}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
        `<meta name="description" content="${safeDesc}" />`
      )
      .replace(
        /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/,
        `<link rel="canonical" href="${articleUrl}" />`
      )
      .replace(
        /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:title" content="${safeTitle}" />`
      )
      .replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:description" content="${safeDesc}" />`
      )
      .replace(
        /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:url" content="${articleUrl}" />`
      )
      .replace(
        /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:image" content="${safeImageUrl}" />`
      )
      .replace(
        "<!-- ARTICLE_JSONLD -->",
        `<script type="application/ld+json">${jsonLd}</script>`
      )
      .replace(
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

async function sendSitemap(req, res) {
  try {
    const articles = await Article.find({}, "_id date").sort({ date: -1 }).lean();
    const staticUrls = STATIC_SITEMAP_PATHS.map(
      (p) => `  <url>\n    <loc>${BASE_URL}${p}</loc>\n  </url>`
    );
    const articleUrls = articles.map((a) => {
      const lastmod = a.date
        ? `\n    <lastmod>${new Date(a.date).toISOString().split("T")[0]}</lastmod>`
        : "";
      return `  <url>\n    <loc>${BASE_URL}/article/${a._id}</loc>${lastmod}\n  </url>`;
    });

    const xml =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      [...staticUrls, ...articleUrls].join("\n") +
      `\n</urlset>`;

    res.type("application/xml").send(xml);
  } catch (err) {
    res.sendFile(path.join(__dirname, "../sitemap.xml"));
  }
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