let blocks_en = [];
let blocks_cs = [];
let uploadedImgUrl = "";
let editingId = null;
let mainUploadPromise = null;

const dropzone = document.getElementById("main-drop-zone");
const fileInput = document.getElementById("file-input");
const preview = document.getElementById("preview");
const previewWrap = document.getElementById("main-preview-wrap");
const clearMainImgBtn = document.getElementById("clear-main-img-btn");
const logoutBtn = document.getElementById("logout-btn");
const cancelEditBtn = document.getElementById("cancel-edit-btn");

function setMainPreview(src) {
  if (src) {
    preview.src = src;
    if (previewWrap) previewWrap.hidden = false;
  } else {
    preview.removeAttribute("src");
    if (previewWrap) previewWrap.hidden = true;
  }
}

if (clearMainImgBtn) {
  clearMainImgBtn.addEventListener("click", () => {
    uploadedImgUrl = "";
    fileInput.value = "";
    setMainPreview("");
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    try {
      await fetch("/api/logout", { method: "POST" });
    } finally {
      window.location.href = "/login";
    }
  });
}

if (cancelEditBtn) {
  cancelEditBtn.addEventListener("click", cancelEdit);
}

document.querySelectorAll("[data-add-block]").forEach((btn) => {
  btn.addEventListener("click", () => {
    addBlock(btn.dataset.lang, btn.dataset.type);
  });
});

async function uploadFile(file) {
  const formData = new FormData();
  formData.append("img", file);
  try {
    const res = await fetch("/api/images/upload", {
      method: "POST",
      body: formData,
    });
    if (res.status === 401) {
      window.location.href = "/login";
      return "";
    }
    if (!res.ok) throw new Error(`Upload failed (${res.status})`);
    const data = await res.json();
    return data.url || "";
  } catch (err) {
    console.error("Chyba při uploadu souboru", err);
    return "";
  }
}

async function handleFile(file) {
  if (!file || !file.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    setMainPreview(e.target.result);
  };
  reader.readAsDataURL(file);
  mainUploadPromise = uploadFile(file).then((url) => {
    uploadedImgUrl = url;
    mainUploadPromise = null;
    return url;
  });
}

fileInput.addEventListener("change", (e) => {
  handleFile(e.target.files[0]);
});

dropzone.addEventListener("click", (e) => {
  if (e.target.tagName !== "LABEL") fileInput.click();
});

dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("dragover");
});

dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("dragover");
});

dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  handleFile(e.dataTransfer.files[0]);
});

function addBlock(lang, type) {
  const blocks = lang === "cs" ? blocks_cs : blocks_en;
  const id = Date.now();
  blocks.push({ id, type, content: "" });
  renderBlocks(lang);
}

function updateBlock(lang, id, value) {
  const blocks = lang === "cs" ? blocks_cs : blocks_en;
  const block = blocks.find((b) => b.id === id);
  if (block) block.content = value;
}

function removeBlock(lang, id) {
  if (lang === "cs") blocks_cs = blocks_cs.filter((b) => b.id !== id);
  else blocks_en = blocks_en.filter((b) => b.id !== id);
  renderBlocks(lang);
}

function moveBlock(lang, id, direction) {
  const blocks = lang === "cs" ? blocks_cs : blocks_en;
  const idx = blocks.findIndex((b) => b.id === id);
  const targetIdx = idx + direction;
  if (idx === -1 || targetIdx < 0 || targetIdx >= blocks.length) return;
  [blocks[idx], blocks[targetIdx]] = [blocks[targetIdx], blocks[idx]];
  renderBlocks(lang);
}

function renderBlocks(lang) {
  const blocks = lang === "cs" ? blocks_cs : blocks_en;
  const container = document.getElementById(`blocks-${lang}`);
  if (!container) return;

  const isEn = localStorage.getItem("lang") === "en";

  container.innerHTML = blocks
    .map(
      (block, index) => `
    <div class="block-item" data-id="${block.id}">
      <div class="block-header">
        <span class="block-badge" data-cs="${block.type === "text" ? "Text" : "Obrázek"}" data-en="${block.type === "text" ? "Text" : "Image"}">
          ${block.type === "text" ? "Text" : isEn ? "Image" : "Obrázek"}
        </span>
        <div class="block-controls">
          <button type="button" class="block-ctrl-btn" data-move-block="${block.id}" data-dir="-1" title="${isEn ? "Move up" : "Posunout nahoru"}" ${index === 0 ? "disabled" : ""}>↑</button>
          <button type="button" class="block-ctrl-btn" data-move-block="${block.id}" data-dir="1" title="${isEn ? "Move down" : "Posunout dolů"}" ${index === blocks.length - 1 ? "disabled" : ""}>↓</button>
          <button type="button" class="block-ctrl-btn block-ctrl-danger" data-remove-block="${block.id}" title="${isEn ? "Remove block" : "Smazat blok"}">✕</button>
        </div>
      </div>
      ${
        block.type === "text"
          ? `<textarea class="admin-text-area" data-text-block="${block.id}" placeholder="${isEn ? "Paragraph text..." : "Text odstavce..."}">${escapeHtml(block.content)}</textarea>`
          : `${block.content ? `<div class="block-img-preview"><img src="${escapeHtml(block.content)}" alt="" /></div>` : ""}
            <div id="drop-block-${block.id}" class="drop-zone drop-zone-compact">
              <span data-cs="${block.content ? "Přetáhni nový obrázek pro výměnu, nebo" : "Přetáhni obrázek sem, nebo"}" data-en="${block.content ? "Drag a new image to replace, or" : "Drag an image here, or"}">${
                block.content
                  ? isEn
                    ? "Drag a new image to replace, or"
                    : "Přetáhni nový obrázek pro výměnu, nebo"
                  : isEn
                    ? "Drag an image here, or"
                    : "Přetáhni obrázek sem, nebo"
              }</span>
              <label for="file-block-${block.id}" data-cs="vyber soubor" data-en="choose a file">${isEn ? "choose a file" : "vyber soubor"}</label>
              <input type="file" id="file-block-${block.id}" accept="image/*" hidden />
            </div>`
      }
    </div>
  `,
    )
    .join("");

  container.querySelectorAll("[data-move-block]").forEach((btn) => {
    btn.addEventListener("click", () => {
      moveBlock(lang, Number(btn.dataset.moveBlock), Number(btn.dataset.dir));
    });
  });

  container.querySelectorAll("[data-remove-block]").forEach((btn) => {
    btn.addEventListener("click", () => {
      removeBlock(lang, Number(btn.dataset.removeBlock));
    });
  });

  container.querySelectorAll("[data-text-block]").forEach((textarea) => {
    textarea.addEventListener("input", () => {
      updateBlock(lang, Number(textarea.dataset.textBlock), textarea.value);
    });
  });

  blocks
    .filter((block) => block.type === "image")
    .forEach((block) => {
      const input = document.getElementById(`file-block-${block.id}`);
      const blockDropzone = document.getElementById(`drop-block-${block.id}`);
      if (!input || !blockDropzone) return;

      input.addEventListener("change", () =>
        handleBlockFile(lang, block.id, input.files[0]),
      );
      blockDropzone.addEventListener("click", (e) => {
        if (e.target.tagName !== "LABEL") input.click();
      });
      blockDropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        blockDropzone.classList.add("dragover");
      });
      blockDropzone.addEventListener("dragleave", () =>
        blockDropzone.classList.remove("dragover"),
      );
      blockDropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        blockDropzone.classList.remove("dragover");
        handleBlockFile(lang, block.id, e.dataTransfer.files[0]);
      });
    });

  if (typeof updateLanguage === "function") updateLanguage();
}

async function handleBlockFile(lang, blockId, file) {
  if (!file || !file.type.startsWith("image/")) return;
  const url = await uploadFile(file);
  updateBlock(lang, blockId, url);
  renderBlocks(lang);
}

async function loadAdminArticles() {
  try {
    const res = await fetch("/api/articles");
    const articles = await res.json();
    const list = document.getElementById("admin-article-list");
    const isEn = localStorage.getItem("lang") === "en";

    list.innerHTML = articles
      .map(
        (article) => `
    <div class="admin-article-item">
      <span data-cs="${escapeHtml(article.title_cs)}" data-en="${escapeHtml(article.title_en)}">${escapeHtml(isEn ? article.title_en : article.title_cs)}</span>
      <span class="article-date">${formatDate(article.date)}</span>
      <div class="admin-article-btns">
        <button type="button" class="admin-btn-secondary" data-action="edit" data-id="${escapeHtml(article._id)}" data-cs="Upravit" data-en="Edit">${isEn ? "Edit" : "Upravit"}</button>
        <button type="button" class="admin-btn-danger" data-action="delete" data-id="${escapeHtml(article._id)}" data-cs="Smazat" data-en="Delete">${isEn ? "Delete" : "Smazat"}</button>
      </div>
    </div>
  `,
      )
      .join("");

    if (typeof updateLanguage === "function") updateLanguage();
  } catch (err) {
    console.error("Chyba při načítání článků", err);
  }
}

async function editArticle(id) {
  try {
    const res = await fetch(`/api/articles/${id}`);
    const article = await res.json();

    document.getElementById("title_cs").value = article.title_cs || "";
    document.getElementById("title_en").value = article.title_en || "";
    document.getElementById("perex_cs").value = article.perex_cs || "";
    document.getElementById("perex_en").value = article.perex_en || "";

    blocks_cs = (article.blocks_cs || []).map((b) => ({
      ...b,
      id: Date.now() + Math.random(),
    }));
    blocks_en = (article.blocks_en || []).map((b) => ({
      ...b,
      id: Date.now() + Math.random(),
    }));
    renderBlocks("cs");
    renderBlocks("en");

    if (article.img) {
      setMainPreview(article.img);
      uploadedImgUrl = article.img;
    } else {
      setMainPreview("");
      uploadedImgUrl = "";
    }

    editingId = id;
    const isEn = localStorage.getItem("lang") === "en";
    const submitBtn = document.querySelector(
      '#article-form button[type="submit"]',
    );
    submitBtn.dataset.cs = "Uložit změny";
    submitBtn.dataset.en = "Save changes";
    submitBtn.textContent = isEn ? "Save changes" : "Uložit změny";
    if (cancelEditBtn) cancelEditBtn.hidden = false;

    document
      .getElementById("article-form")
      .scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    console.error("Chyba při načítání článku pro editaci", err);
  }
}

function cancelEdit() {
  editingId = null;
  uploadedImgUrl = "";
  blocks_cs = [];
  blocks_en = [];
  renderBlocks("cs");
  renderBlocks("en");
  document.getElementById("article-form").reset();
  setMainPreview("");

  const isEn = localStorage.getItem("lang") === "en";
  const submitBtn = document.querySelector(
    '#article-form button[type="submit"]',
  );
  submitBtn.dataset.cs = "Přidat článek";
  submitBtn.dataset.en = "Add article";
  submitBtn.textContent = isEn ? "Add article" : "Přidat článek";

  const cancelBtn = document.getElementById("cancel-edit-btn");
  if (cancelBtn) cancelBtn.hidden = true;
}

async function deleteArticle(id) {
  const isEn = localStorage.getItem("lang") === "en";
  try {
    const confirmMsg = isEn
      ? "Are you sure you want to delete this article?"
      : "Opravdu chcete tento článek smazat?";
    if (!confirm(confirmMsg)) return;

    const res = await fetch(`/api/articles/${id}`, { method: "DELETE" });
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    if (!res.ok) throw new Error(`Delete failed (${res.status})`);
    if (editingId === id) {
      cancelEdit();
    }
    loadAdminArticles();
  } catch (err) {
    console.error("Chyba při mazání článku", err);
    alert(
      isEn
        ? "Failed to delete the article. Please try again."
        : "Nepodařilo se smazat článek. Zkuste to znovu.",
    );
  }
}

document
  .getElementById("article-form")
  .addEventListener("submit", async (e) => {
    try {
      e.preventDefault();

      blocks_cs.forEach((b) => {
        if (b.type === "text") {
          const el = document.querySelector(`[data-id="${b.id}"] textarea`);
          if (el) b.content = el.value;
        }
      });
      blocks_en.forEach((b) => {
        if (b.type === "text") {
          const el = document.querySelector(`[data-id="${b.id}"] textarea`);
          if (el) b.content = el.value;
        }
      });

      if (mainUploadPromise) {
        await mainUploadPromise;
      }

      const article = {
        title_cs: document.getElementById("title_cs").value,
        title_en: document.getElementById("title_en").value,
        perex_cs: document.getElementById("perex_cs").value,
        perex_en: document.getElementById("perex_en").value,
        blocks_cs: blocks_cs.map(({ type, content }) => ({ type, content })),
        blocks_en: blocks_en.map(({ type, content }) => ({ type, content })),
        img: uploadedImgUrl || "",
      };

      const isEn = localStorage.getItem("lang") === "en";
      let res;
      if (editingId) {
        res = await fetch(`/api/articles/${editingId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(article),
        });
      } else {
        res = await fetch("/api/articles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(article),
        });
      }

      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!res.ok) {
        alert(
          isEn
            ? "Failed to save the article. Please try again."
            : "Nepodařilo se uložit článek. Zkuste to znovu.",
        );
        return;
      }

      if (editingId) {
        cancelEdit();
      } else {
        e.target.reset();
        setMainPreview("");
        uploadedImgUrl = "";
        blocks_cs = [];
        blocks_en = [];
        renderBlocks("cs");
        renderBlocks("en");
      }

      loadAdminArticles();
    } catch (err) {
      console.error("Chyba při ukládání článku", err);
    }
  });

document.getElementById("admin-article-list").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;

  if (btn.dataset.action === "edit") editArticle(btn.dataset.id);
  if (btn.dataset.action === "delete") deleteArticle(btn.dataset.id);
});

loadAdminArticles();