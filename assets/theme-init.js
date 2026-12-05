/* Applique le thème avant le premier affichage. Même clé que l'outil. */
(function () {
  try {
    var t = localStorage.getItem("detecteur.theme");
    var sombre = t === "dark" || (!t && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = sombre ? "dark" : "light";
  } catch (e) {
    document.documentElement.dataset.theme = "light";
  }
})();
