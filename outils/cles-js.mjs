/**
 * Phrases des scripts à traduire : chaque t("…"), tn(n, "…", "…") et T("…")
 * écrit en toutes lettres, plus quelques constantes affichées telles quelles.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const RACINE = new URL("../", import.meta.url).pathname;

function fichiers(dir, acc = []) {
  for (const nom of readdirSync(dir)) {
    if (nom === "vendor" || nom === "test" || nom === "i18n") continue;
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) fichiers(chemin, acc);
    else if (nom.endsWith(".js")) acc.push(chemin);
  }
  return acc;
}

function litteral(src, i) {
  const q = src[i];
  let j = i + 1;
  let s = "";
  while (j < src.length && src[j] !== q) {
    if (src[j] === "\\") { s += src[j + 1] === "n" ? "\n" : src[j + 1]; j += 2; continue; }
    if (q === "`" && src[j] === "$" && src[j + 1] === "{") return null;
    s += src[j];
    j += 1;
  }
  return s;
}

/** Valeurs affichées après passage par t(), venues des données ou des constantes. */
const EN_PLUS = [
  "ia", "humain", "incertain", "zone grise", "exacte", "reformulation", "reformulation profonde", "web", "web-phrase", "local",
  "caractère invisible", "lettres d'un autre alphabet", "lettres de style Unicode", "espace inhabituel", "lettres espacées",
  "la phrase n’a pas été retrouvée dans le texte lu",
];

export function clesJs() {
  const cles = new Set(EN_PLUS);
  for (const f of [...fichiers(join(RACINE, "detecteur")), join(RACINE, "assets/site.js")]) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/\b(?:t|T)\(\s*(?=["'`])/g)) {
      const s = litteral(src, m.index + m[0].length);
      if (s) cles.add(s);
    }
    for (const m of src.matchAll(/\btn\(\s*[^,]+,\s*(?=["'`])/g)) {
      let i = m.index + m[0].length;
      const un = litteral(src, i);
      if (un != null) cles.add(un);
      i = src.indexOf(src[i], i + 1) + 1;
      const reste = /^\s*,\s*/.exec(src.slice(i));
      if (reste) {
        const plusieurs = litteral(src, i + reste[0].length);
        if (plusieurs) cles.add(plusieurs);
      }
    }
    for (const m of src.matchAll(/export const (?:AVERTISSEMENT_\w+|NOTE_\w+) =\s*\n?\s*"([^"]+)"/g)) cles.add(m[1]);
  }
  const reecriture = readFileSync(join(RACINE, "detecteur/lib/reecriture.js"), "utf8");
  const cat = /export const CATEGORIES = \{([\s\S]*?)\};/.exec(reecriture)[1];
  for (const m of cat.matchAll(/:\s*"([^"]+)"/g)) cles.add(m[1]);
  for (const m of readFileSync(join(RACINE, "detecteur/lib/extraction.js"), "utf8").matchAll(/return "(texte [^"]+)"/g)) cles.add(m[1]);
  const config = readFileSync(join(RACINE, "assets/config.js"), "utf8");
  for (const champ of ["baseline", "titre", "texte", "libelle"]) {
    const m = new RegExp(`${champ}: "([^"]+)"`).exec(config);
    if (m) cles.add(m[1]);
  }
  const outil = readFileSync(join(RACINE, "detecteur/index.html"), "utf8");
  for (const m of outil.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    for (const s of m[1].matchAll(/"([^"]*[àâçéèêëîïôûùœ’][^"]*)"/g)) cles.add(s[1]);
  }
  return [...cles];
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  console.log(JSON.stringify(clesJs(), null, 1));
}
