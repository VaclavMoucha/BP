function getLang() {
  return localStorage.getItem("lang") || "cs";
}
function formatDate(date) {
  return new Date(date).toLocaleDateString(
    getLang() === "cs" ? "cs-CZ" : "en-US",
  );
}
function shorten(text, max = 155) {
  if (!text || text.length <= max) return text || "";
  return text.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}

function setMeta(title, description) {
  const suffix =
    getLang() === "cs"
      ? "Laboratoř bateriových systémů a emobility"
      : "Laboratory of Battery Systems and Emobility";
  document.title = `${title} | ${suffix}`;

  let meta = document.querySelector('meta[name="description"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "description";
    document.head.appendChild(meta);
  }
  meta.content = description;
}
function safeEscape(str = "") {
  if (typeof escapeHtml === "function") return escapeHtml(str);
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeImageUrl(url, fallback = "") {
  if (typeof url !== "string") return fallback;
  const trimmed = url.trim();
  if (/^\/(api\/images|img)\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function renderBlocksClient(blocks, fallback) {
  if (blocks && blocks.length != 0) {
    return blocks
      .map((block) => {
        if (block.type === "text")
          return `<p class="article-block-text">${safeEscape(block.content)}</p>`;
        if (block.type === "image") {
          const safeSrc = sanitizeImageUrl(block.content);
          return safeSrc
            ? `<img class="article-block-img" src="${safeEscape(safeSrc)}" alt="Obrázek" loading="lazy" />`
            : "";
        }
        return "";
      })
      .join("");
  }
  return fallback ? `<p class="article-block-text">${safeEscape(fallback)}</p>` : "";
}
async function renderList(force = false) {
  const list = document.querySelector(".article-list");
  const lang = getLang();
  if (!list) return;
  if (!force && list.children.length > 0 && lang === "cs") return;
  try {
    const res = await fetch("/api/articles");
    const articles = await res.json();
    list.innerHTML = articles
      .map((article) => {
        const titleCs = safeEscape(article.title_cs);
        const titleEn = safeEscape(article.title_en);
        const perexCs = safeEscape(article.perex_cs);
        const perexEn = safeEscape(article.perex_en);
        const activeTitle = safeEscape(article["title_" + lang]);
        const activePerex = safeEscape(article["perex_" + lang]);
        const imgSrc = safeEscape(sanitizeImageUrl(article.img, "/img/placeholder.jpg"));
        return `
      <a href="/article/${safeEscape(article._id)}" class="article-card">
        <img src="${imgSrc}" alt="${activeTitle}" loading="lazy" />
        <div class="article-info">
          <h2 data-cs="${titleCs}" data-en="${titleEn}">${activeTitle}</h2>
          <span class="article-date">${formatDate(article.date)}</span>
          <p data-cs="${perexCs}" data-en="${perexEn}">${activePerex}</p>
        </div>
      </a>
    `;
      })
      .join("");
  } catch (err) {
    console.warn("articles.js: fetch selhal", err);
  }
}
async function renderArticle(){
  const detail = document.querySelector(".article-detail");
  if (!detail) return;
  const lang = getLang();
  const id = window.location.pathname.split("/").pop();   
  if (!id || !/^[a-fA-F0-9]{24}$/.test(id)) return;
  try {
    const res = await fetch(`/api/articles/${id}`);
    if (!res.ok) return;
    const article = await res.json();
    const titleCs = safeEscape(article.title_cs);
    const titleEn = safeEscape(article.title_en);
    const activeTitle = safeEscape(article["title_" + lang]);
    const imgSrc = safeEscape(sanitizeImageUrl(article.img, "/img/placeholder.jpg"));
    detail.innerHTML = `
      <h1 data-cs="${titleCs}" data-en="${titleEn}">${activeTitle}</h1>
      <span class="article-date">${formatDate(article.date)}</span>
      <img src="${imgSrc}" alt="${activeTitle}" />
      <div class="article-content">
        ${renderBlocksClient(article["blocks_" + lang], article["content_" + lang])}
      </div>
    `;
    setMeta(article["title_" + lang], shorten(article["perex_" + lang]));
  } catch (err) {
    console.warn("articles.js: fetch selhal", err);
  }
}
renderList();
renderArticle();