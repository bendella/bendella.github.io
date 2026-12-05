/**
 * Traduction des messages de l'outil.
 * Les pages traduites chargent /assets/i18n/<langue>.js, qui remplit
 * window.TRADUCTIONS (clé = phrase française). Sans ce fichier, et sous Node
 * pour les tests, tout reste en français.
 */
const DICO = globalThis.TRADUCTIONS || {};

export const LANGUE = String(globalThis.document?.documentElement?.lang || "fr").slice(0, 2).toLowerCase();

const LOCALES = { fr: "fr-FR", en: "en-US", ar: "ar-MA", hi: "hi-IN", zh: "zh-CN", tr: "tr-TR" };
export const LOCALE = LOCALES[LANGUE] || "fr-FR";

/** t("Lecture de {nom}…", { nom }) : phrase traduite, variables remplacées. */
export function t(fr, vars) {
  let s = Object.hasOwn(DICO, fr) ? DICO[fr] : fr;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(vars, k) ? String(vars[k]) : m));
  return s;
}

/** Choisit la forme singulier ou pluriel, puis traduit. */
export function tn(n, un, plusieurs, vars = {}) {
  return t(n > 1 ? plusieurs : un, { n: nb(n), ...vars });
}

/** Nombre écrit à la manière de la langue de la page. */
export function nb(n, decimales) {
  const options = decimales == null ? {} : { minimumFractionDigits: decimales, maximumFractionDigits: decimales };
  return Number(n).toLocaleString(LOCALE, options);
}
