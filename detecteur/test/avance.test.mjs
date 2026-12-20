/**
 * Le site public n’expose ni clé d’API, ni modèle, ni adresse de service
 * à saisir. La recherche web garde son bouton et sa case, sans champ d’adresse.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const RACINE = new URL("../../", import.meta.url);
const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

function fichiersPublies(dir, acc = []) {
  for (const nom of readdirSync(dir)) {
    if (nom === ".git" || nom === "node_modules" || nom === "vendor" || nom === "test" || nom === "outils" || nom === "traductions" || nom === "api" || nom === ".claude") continue;
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) fichiersPublies(chemin, acc);
    else if (/\.(html|js|css)$/.test(nom)) acc.push(chemin);
  }
  return acc;
}

test("aucun bloc de modèle de langage dans la page de l’outil", () => {
  assert.doesNotMatch(page, /llm-gabarit|llm-cle|Clé API|OpenRouter|gpt-4o-mini|openrouter/);
  assert.doesNotMatch(app, /llm-gabarit|OpenRouter|gpt-4o-mini|openrouter|avance/);
  assert.match(page, /id="recherche-auto"/);
  assert.match(page, /id="recherche-lancer"/);
  assert.doesNotMatch(page, /recherche-adresse|recherche-url|Adresse du service/);
  assert.match(app, /RECHERCHE_URL_DEFAUT/);
  const web = readFileSync(new URL("../lib/web.js", import.meta.url), "utf8");
  assert.match(web, /https:\/\/api\.detecteuriaplagiat\.com\/api\/recherche/);
  assert.doesNotMatch(web, /bendella|vercel\.app/);
});

test("les fichiers publiés ne citent ni OpenRouter ni gpt-4o-mini", () => {
  for (const fichier of fichiersPublies(new URL(".", RACINE).pathname)) {
    const texte = readFileSync(fichier, "utf8");
    assert.doesNotMatch(texte, /OpenRouter|openrouter|gpt-4o-mini|llm-gabarit/, fichier);
  }
});

test("les pages publiques ne montrent pas l’URL du service ni une clé à saisir", () => {
  const fichiers = [
    new URL("../../index.html", import.meta.url),
    new URL("../../confidentialite.html", import.meta.url),
    new URL("../../guides/detecteur-ia-gratuit.html", import.meta.url),
    new URL("../../guides/ameliorer-le-style.html", import.meta.url),
    new URL("../../guides/rapport-de-similitude.html", import.meta.url),
  ];
  for (const fichier of fichiers) {
    const html = readFileSync(fichier, "utf8");
    assert.doesNotMatch(html, /bendella-github-io\.vercel\.app/, fichier.pathname);
    assert.doesNotMatch(html, /Clé API/, fichier.pathname);
    assert.doesNotMatch(html, /clé d’un modèle|clé de modèle|collez une clé|avec votre clé/, fichier.pathname);
  }
});
