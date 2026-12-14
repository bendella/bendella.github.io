/** Pages traduites et langues du site. Le français est la langue de référence. */
export const PAGES = ["index.html", "detecteur/index.html", "confidentialite.html", "mentions-legales.html", "contact.html",
  "guides/index.html", "guides/detecteur-ia-gratuit.html", "guides/verifier-texte-chatgpt.html", "guides/rapport-de-similitude.html",
  "guides/caracteres-caches.html", "guides/citer-ses-sources.html", "guides/ameliorer-le-style.html"];

/** Pages en français seulement, ajoutées au sitemap sans versions traduites. */
export const PAGES_FR_SEULEMENT = ["a-propos.html"];

export const SITE_URL = "https://detecteuriaplagiat.com";

export const LANGUES = [
  { code: "fr", hreflang: "fr", locale: "fr_FR", nom: "Français" },
  { code: "en", hreflang: "en", locale: "en_US", nom: "English", etiquette: "Language" },
  { code: "ar", hreflang: "ar", locale: "ar_AR", nom: "العربية", etiquette: "اللغة", rtl: true },
  { code: "hi", hreflang: "hi", locale: "hi_IN", nom: "हिन्दी", etiquette: "भाषा" },
  { code: "zh", hreflang: "zh-Hans", locale: "zh_CN", nom: "中文", etiquette: "语言" },
  { code: "tr", hreflang: "tr", locale: "tr_TR", nom: "Türkçe", etiquette: "Dil" },
];
