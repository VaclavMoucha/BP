function initHeader() {
  const hamburger = document.querySelector(".hamburger");
  const navMenu = document.querySelector(".dropdownMenu");
  const button = document.getElementById("langButton");
  const button2 = document.getElementById("langButton2");

  let lang = localStorage.getItem("lang") || "cs";
  const buttons = [button, button2].filter(Boolean);

  function updateLanguage() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-en]").forEach((el) => {
      const text = el.getAttribute(`data-${lang}`);
      if (text !== null) el.textContent = text;
    });
  }

  updateLanguage();

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      lang = lang === "cs" ? "en" : "cs";
      localStorage.setItem("lang", lang);
      updateLanguage();
      if (typeof renderList === "function") renderList(true);
      if (typeof renderArticle === "function") renderArticle();
      if (typeof updateBatteryChart === "function") updateBatteryChart();
    });
  });

  if (hamburger && navMenu) {
    const toggleMenu = () => {
      navMenu.style.display = navMenu.style.display === "flex" ? "none" : "flex";
    };
    hamburger.addEventListener("click", toggleMenu);
    hamburger.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggleMenu();
      }
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 900) navMenu.style.display = "none";
    });
  }
}
initHeader();