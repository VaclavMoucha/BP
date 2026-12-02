document.documentElement.classList.remove("no-js");
document.documentElement.classList.add("js");
window.addEventListener("load", () => {
  const preloader = document.querySelector(".preloader");
  preloader.classList.add("hidden");
});
function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}