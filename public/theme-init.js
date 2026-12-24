// Applies the theme before the app loads, so there is no flash of the wrong
// one. The default is "system": follow the device's light/dark setting.
// Loaded as a file (the site's CSP allows no inline scripts).
(function () {
  var stored = null;
  try { stored = localStorage.getItem("vite-ui-theme"); } catch (e) { /* storage blocked */ }
  var choice = stored === "light" || stored === "dark" ? stored : "system";
  var dark = choice === "dark" || (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  var root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(dark ? "dark" : "light");
  root.style.colorScheme = dark ? "dark" : "light";
})();
