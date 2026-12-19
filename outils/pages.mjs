/** Pages traduites et langues du site. Le français est la langue de référence. */
export const PAGES = ["index.html", "detecteur/index.html", "confidentialite.html", "mentions-legales.html", "contact.html",
  "a-propos.html",
  "guides/index.html", "guides/detecteur-ia-gratuit.html", "guides/verifier-texte-chatgpt.html", "guides/rapport-de-similitude.html",
  "guides/caracteres-caches.html", "guides/citer-ses-sources.html", "guides/ameliorer-le-style.html",
  "guides/test-detecteur-ia-25-textes.html"];

/** Langues retirées du site. Le générateur efface leurs pages et leurs scripts. */
export const LANGUES_RETIREES = ["ar", "hi", "zh", "tr"];

export const SITE_URL = "https://detecteuriaplagiat.com";

export const LANGUES = [
  { code: "fr", hreflang: "fr", locale: "fr_FR", nom: "Français" },
  { code: "en", hreflang: "en", locale: "en_US", nom: "English", etiquette: "Language" },
];
