document.documentElement.classList.remove("no-js");
document.documentElement.classList.add("js");
let backButton = document.querySelector(".back-button");

if (backButton) {
  backButton.addEventListener("click", () => {
    window.history.back();
  });
}
function hidePreloader() {
  const preloader = document.querySelector(".preloader");
  if (preloader) preloader.classList.add("hidden");
}

if (document.readyState === "complete") {
  hidePreloader();
} else {
  const preloaderTimeout = setTimeout(hidePreloader, 1000);
  window.addEventListener(
    "load",
    () => {
      clearTimeout(preloaderTimeout);
      hidePreloader();
    },
    { once: true },
  );
}
function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}