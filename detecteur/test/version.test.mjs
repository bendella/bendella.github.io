/**
 * Tous les scripts servis au navigateur portent la même chaîne ?v=.
 * Un déploiement la change partout : le cache de dix minutes de GitHub Pages
 * ne peut plus mélanger un ancien module avec un nouveau.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const RACINE = new URL("../", import.meta.url);
const SITE = new URL("../../", import.meta.url);

function lire(url) {
  return readFileSync(url, "utf8");
}

function fichiersJs(dir, acc = []) {
  for (const nom of readdirSync(dir)) {
    if (nom === "vendor" || nom === "test") continue;
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) fichiersJs(chemin, acc);
    else if (nom.endsWith(".js")) acc.push(chemin);
  }
  return acc;
}

function specificateurs(source) {
  const trouvés = [];
  const motifs = [
    /from\s+["'](\.[^"']+)["']/g,
    /import\(\s*["'](\.[^"']+)["']\s*\)/g,
    /new URL\(\s*["'](\.[^"']+)["']/g,
  ];
  for (const motif of motifs) {
    for (const m of source.matchAll(motif)) trouvés.push(m[1]);
  }
  return trouvés;
}

function urlsHtml(source) {
  const trouvés = [];
  for (const m of source.matchAll(/<(script|link)\b[^>]*>/g)) {
    const balise = m[0];
    if (balise.startsWith("<link") && !/rel="stylesheet"/.test(balise)) continue;
    const href = /(?:src|href)="([^"]+)"/.exec(balise);
    if (!href) continue;
    const url = href[1];
    if (/^(https?:|data:)/.test(url)) continue;
    if (!/\.(js|mjs|css)(\?|$)/.test(url)) continue;
    trouvés.push(url);
  }
  return trouvés;
}

test("scripts et modules du site partagent une seule version de cache", () => {
  const refs = [];
  for (const fichier of fichiersJs(new URL(".", RACINE).pathname)) {
    for (const spec of specificateurs(lire(fichier))) refs.push(spec);
  }
  for (const page of [
    "index.html",
    "404.html",
    "confidentialite.html",
    "contact.html",
    "mentions-legales.html",
    "a-propos.html",
    "detecteur/index.html",
    "guides/index.html",
    "guides/detecteur-ia-gratuit.html",
    "guides/verifier-texte-chatgpt.html",
    "guides/rapport-de-similitude.html",
    "guides/caracteres-caches.html",
    "guides/citer-ses-sources.html",
    "guides/ameliorer-le-style.html",
    "guides/test-detecteur-ia-25-textes.html",
    "guides/score-detection-ia-interpretation.html",
    "guides/faux-positifs-detection-ia.html",
    "guides/etudiant-accuse-ia-a-tort.html",
    "guides/plagiat-similitude-ia-differences.html",
    "guides/paraphrase-honnete-sans-plagiat.html",
    "guides/declarer-usage-ia-memoire.html",
    "guides/guide-enseignants-evaluation-ia.html",
    "guides/tournures-lourdes-francais.html",
  ]) {
    for (const url of urlsHtml(lire(new URL(page, SITE)))) refs.push(url);
  }
  assert.ok(refs.length > 20);
  const versions = new Set();
  for (const ref of refs) {
    const m = /\?v=([A-Za-z0-9._-]+)$/.exec(ref);
    assert.ok(m, `adresse sans version : ${ref}`);
    versions.add(m[1]);
  }
  assert.equal(versions.size, 1);
  assert.equal([...versions][0], "20261220r1");
});
