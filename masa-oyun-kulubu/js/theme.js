(function () {
  "use strict";

  const root = document.documentElement;
  const button = document.getElementById("themeBtn");
  if (!button) return;

  let dark = false;
  try { dark = localStorage.getItem("masa-theme") === "dark"; } catch (_) {}

  function applyTheme() {
    root.dataset.theme = dark ? "dark" : "light";
    button.textContent = dark ? "☀️" : "🌙";
    button.title = dark ? "Açık temayı aç" : "Koyu temayı aç";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(dark));
  }

  button.addEventListener("click", function () {
    dark = !dark;
    applyTheme();
    try { localStorage.setItem("masa-theme", dark ? "dark" : "light"); } catch (_) {}
  });

  applyTheme();
})();
