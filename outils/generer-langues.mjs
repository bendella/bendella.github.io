/**
 * Génère les versions traduites du site à partir des pages françaises.
 *
 *   node outils/generer-langues.mjs            écrit les pages /en/
 *   node outils/generer-langues.mjs --verifier  échoue si un fichier n'est pas à jour
 *
 * Les pages françaises restent la référence : on les modifie, puis on relance
 * ce script. Une phrase française sans traduction arrête le script et la liste
 * s'affiche : rien n'est publié à moitié traduit.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { normaliser, parcourir } from "./html-textes.mjs";
import { clesJs } from "./cles-js.mjs";
import { LANGUES, LANGUES_RETIREES, PAGES, PAGES_FR, SITE_URL } from "./pages.mjs";

const RACINE = new URL("../", import.meta.url);
const verifier = process.argv.includes("--verifier");
const ecarts = [];
const manquants = new Map();

function lire(chemin) {
  return readFileSync(new URL(chemin, RACINE), "utf8");
}

function ecrire(chemin, contenu) {
  const url = new URL(chemin, RACINE);
  const avant = existsSync(url) ? readFileSync(url, "utf8") : null;
  if (avant === contenu) return;
  if (verifier) {
    ecarts.push(chemin);
    return;
  }
  mkdirSync(dirname(url.pathname), { recursive: true });
  writeFileSync(url, contenu);
}

/** Textes laissés tels quels : noms propres, adresses, extensions de fichier. */
function aGarder(cle) {
  return /^(<!doctype|https?:\/\/|www\.|[\w.-]+@[\w.-]+$|ca-pub-|assets\/|\.[a-z]+$|ads\.txt$|\(\.txt, \.docx, \.pdf\)$)/i.test(cle)
    || ["Alinéa", "OpenAI", "Mistral", "Groq", "CNIL", "CNDP", "Langue"].includes(cle)
    || LANGUES.some((l) => l.nom === cle);
}

/** Adresse publique d'une page : / pour index.html, /detecteur/ pour detecteur/index.html. */
function cheminPublic(page) {
  return "/" + page.replace(/index\.html$/, "");
}

function urlLangue(code, page) {
  const prefixe = code === "fr" ? "" : `/${code}`;
  return prefixe + cheminPublic(page);
}

function pageFrSeulement(page) {
  return PAGES_FR.includes(page);
}

function blocTete(page) {
  const langues = pageFrSeulement(page) ? LANGUES.filter((l) => l.code === "fr") : LANGUES;
  const liens = langues.map((l) => `<link rel="alternate" hreflang="${l.hreflang}" href="${SITE_URL}${urlLangue(l.code, page)}">`);
  liens.push(`<link rel="alternate" hreflang="x-default" href="${SITE_URL}${urlLangue("fr", page)}">`);
  return `<!--langues-tete-->\n  ${liens.join("\n  ")}\n  <!--/langues-tete-->`;
}

function blocBarre(page, actuelle) {
  if (pageFrSeulement(page)) {
    return `<!--langues-barre-->\n  <div class="barre-langues"><nav class="cadre" aria-label="Langue"><a href="${urlLangue("fr", page)}" hreflang="fr" lang="fr" aria-current="true">Français</a><a href="/en/guides/" hreflang="en" lang="en">English guides</a></nav></div>\n  <!--/langues-barre-->`;
  }
  const liens = LANGUES.map((l) => {
    const courant = l.code === actuelle ? ' aria-current="true"' : "";
    return `<a href="${urlLangue(l.code, page)}" hreflang="${l.hreflang}" lang="${l.hreflang}"${courant}>${l.nom}</a>`;
  });
  const etiquette = actuelle === "fr" ? "Langue" : (LANGUES.find((l) => l.code === actuelle).etiquette);
  return `<!--langues-barre-->\n  <div class="barre-langues"><nav class="cadre" aria-label="${etiquette}">${liens.join("")}</nav></div>\n  <!--/langues-barre-->`;
}

/** Pose ou met à jour les deux blocs de langue dans une page. */
function poserBlocs(html, page, code) {
  const tete = blocTete(page);
  const barre = blocBarre(page, code);
  if (html.includes("<!--langues-tete-->")) {
    html = html.replace(/<!--langues-tete-->[\s\S]*?<!--\/langues-tete-->/, tete);
  } else {
    html = html.replace("</head>", `  ${tete}\n</head>`);
  }
  if (html.includes("<!--langues-barre-->")) {
    html = html.replace(/<!--langues-barre-->[\s\S]*?<!--\/langues-barre-->/, barre);
  } else {
    html = html.replace(/(<a class="skip"[^>]*>[^<]*<\/a>)/, `$1\n  ${barre}`);
  }
  return html;
}

const PAGES_PUBLIQUES = new Set(PAGES.map(cheminPublic).concat(PAGES.map((p) => "/" + p)));
const PAGES_FR_PUBLIQUES = new Set(PAGES_FR.map(cheminPublic).concat(PAGES_FR.map((p) => "/" + p)));

/** Rend une adresse relative absolue (depuis la racine) et l'envoie vers la bonne langue. */
function adresse(valeur, page, code) {
  if (/^(https?:|mailto:|tel:|data:|#|\/\/)/.test(valeur) || valeur === "") return valeur;
  const base = new URL("https://x" + cheminPublic(page));
  const u = new URL(valeur, base);
  let chemin = u.pathname;
  if (PAGES_PUBLIQUES.has(chemin)) {
    chemin = `/${code}${chemin.replace(/index\.html$/, "")}`;
  } else if (PAGES_FR_PUBLIQUES.has(chemin)) {
    chemin = cheminPublic(chemin.replace(/^\//, ""));
  }
  return chemin + u.search + u.hash;
}

const sansEntites = (s) => normaliser(s.replace(/&nbsp;|\u00a0/g, " "));

function traduirePage(page, langue, dico, dicoJs) {
  const dicoSimple = Object.fromEntries(Object.entries(dico).map(([k, v]) => [sansEntites(k), v]));
  let html = lire(page);
  const manque = (cle) => {
    if (!manquants.has(langue.code)) manquants.set(langue.code, new Set());
    manquants.get(langue.code).add(cle);
    return cle;
  };
  html = parcourir(html, (cle) => {
    if (Object.hasOwn(dico, cle)) return dico[cle];
    // Données pour Google : mêmes phrases que la page, sans espace insécable.
    const simple = sansEntites(cle);
    if (Object.hasOwn(dicoSimple, simple)) return dicoSimple[simple].replace(/&nbsp;/g, " ");
    if (aGarder(cle)) return cle;
    return manque(cle);
  });
  // Chaînes des petits scripts écrits dans la page.
  html = html.replace(/(<script>)([\s\S]*?)(<\/script>)/g, (_, a, code, b) => a + code.replace(/"([^"]*\p{L}[^"]*)"/gu, (tout, s) => {
    if (Object.hasOwn(dicoJs, s)) return JSON.stringify(dicoJs[s]);
    return /[àâçéèêëîïôûùœ’]/i.test(s) ? (manque(s), tout) : tout;
  }) + b);
  html = html.replace(/<html lang="fr">/, `<html lang="${langue.hreflang}"${langue.rtl ? ' dir="rtl"' : ""}>`);
  html = html.replace(/(<meta property="og:locale" content=")fr_FR(")/, `$1${langue.locale}$2`);
  html = html.replace(/"inLanguage": "fr"/, `"inLanguage": "${langue.hreflang}"`);
  const ici = SITE_URL + urlLangue(langue.code, page);
  html = html.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${ici}$2`);
  html = html.replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${ici}$2`);
  html = html.replace(/("(?:url|item|mainEntityOfPage|@id)": ")https:\/\/detecteuriaplagiat\.com(\/[^"]*)(")/g, (_, a, chemin, b) => a + SITE_URL + adresse(chemin, page, langue.code) + b);
  html = html.replace(/\s(href|src)="([^"]*)"/g, (tout, attr, v) => ` ${attr}="${adresse(v, page, langue.code)}"`);
  // Les textes des scripts arrivent avant site.js et l'outil.
  const version = (/site\.js\?v=([\w.-]+)/.exec(html) || [])[1];
  html = html.replace(/(\s*)(<script src="\/assets\/config\.js[^"]*"><\/script>)/, `$1<script src="/assets/i18n/${langue.code}.js?v=${version}"></script>$1$2`);
  return poserBlocs(html, page, langue.code);
}

function fichierJs(langue, dicoJs) {
  return `/* Généré par outils/generer-langues.mjs depuis traductions/${langue.code}.json : ne pas modifier à la main. */\nwindow.TRADUCTIONS = ${JSON.stringify(dicoJs, null, 1)};\n`;
}

const RACINE_CHEMIN = fileURLToPath(RACINE);

function dateDuJour() {
  return new Date().toISOString().slice(0, 10);
}

/** Dernier jour où ce fichier a changé. Un fichier modifié et pas encore commité compte pour aujourd’hui. */
function dateFichier(chemin) {
  try {
    const sale = execFileSync("git", ["status", "--porcelain", "--", chemin], { cwd: RACINE_CHEMIN, encoding: "utf8" }).trim();
    if (sale) return dateDuJour();
    const date = execFileSync("git", ["log", "-1", "--format=%cs", "--", chemin], { cwd: RACINE_CHEMIN, encoding: "utf8" }).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  } catch {
    /* dépôt absent : on date du jour */
  }
  return dateDuJour();
}

function plusRecente(a, b) {
  return a > b ? a : b;
}

function lastmod(page, code) {
  const source = dateFichier(page);
  if (code === "fr") return source;
  return plusRecente(source, dateFichier(`traductions/${code}.json`));
}

function plan() {
  const lignes = [];
  for (const page of PAGES) {
    for (const l of LANGUES) {
      lignes.push(`  <url>\n    <loc>${SITE_URL}${urlLangue(l.code, page)}</loc>\n    <lastmod>${lastmod(page, l.code)}</lastmod>`);
      for (const autre of LANGUES) {
        lignes.push(`    <xhtml:link rel="alternate" hreflang="${autre.hreflang}" href="${SITE_URL}${urlLangue(autre.code, page)}"/>`);
      }
      lignes.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}${urlLangue("fr", page)}"/>\n  </url>`);
    }
  }
  for (const page of PAGES_FR) {
    lignes.push(`  <url>\n    <loc>${SITE_URL}${cheminPublic(page)}</loc>\n    <lastmod>${dateFichier(page)}</lastmod>`);
    lignes.push(`    <xhtml:link rel="alternate" hreflang="fr" href="${SITE_URL}${cheminPublic(page)}"/>`);
    lignes.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}${cheminPublic(page)}"/>\n  </url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${lignes.join("\n")}\n</urlset>\n`;
}

function retirerLangues() {
  for (const code of LANGUES_RETIREES) {
    const dossier = new URL(`${code}/`, RACINE);
    const script = new URL(`assets/i18n/${code}.js`, RACINE);
    if (verifier) {
      if (existsSync(dossier)) ecarts.push(`${code}/`);
      if (existsSync(script)) ecarts.push(`assets/i18n/${code}.js`);
      continue;
    }
    rmSync(dossier, { recursive: true, force: true });
    rmSync(script, { force: true });
  }
}

for (const page of PAGES) ecrire(page, poserBlocs(lire(page), page, "fr"));
for (const page of PAGES_FR) ecrire(page, poserBlocs(lire(page), page, "fr"));

for (const langue of LANGUES.filter((l) => l.code !== "fr")) {
  const { pages: dico = {}, js: dicoJs = {} } = JSON.parse(lire(`traductions/${langue.code}.json`));
  for (const cle of clesJs()) {
    if (!Object.hasOwn(dicoJs, cle)) {
      if (!manquants.has(langue.code)) manquants.set(langue.code, new Set());
      manquants.get(langue.code).add(`[script] ${cle}`);
    }
  }
  const normalise = Object.fromEntries(Object.entries(dico).map(([k, v]) => [normaliser(k), v]));
  for (const page of PAGES) ecrire(`${langue.code}/${page}`, traduirePage(page, langue, normalise, dicoJs));
  ecrire(`assets/i18n/${langue.code}.js`, fichierJs(langue, dicoJs));
}
retirerLangues();
ecrire("sitemap.xml", plan());

if (manquants.size) {
  for (const [code, cles] of manquants) {
    console.error(`\n${code} : ${cles.size} texte(s) sans traduction`);
    for (const c of cles) console.error(`  ${JSON.stringify(c)}`);
  }
  process.exit(1);
}
if (ecarts.length) {
  console.error(`Fichiers pas à jour (relancer node outils/generer-langues.mjs) :\n  ${ecarts.join("\n  ")}`);
  process.exit(1);
}
