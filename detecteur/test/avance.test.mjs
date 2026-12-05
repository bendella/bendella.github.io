/**
 * Le public ne voit ni la clé d’API ni l’adresse du service de recherche.
 * Les deux ne sont montés que si l’URL contient ?avance=1.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

function horsGabarit(html) {
  const debut = html.indexOf('<template id="llm-gabarit">');
  const fin = html.indexOf("</template>", debut);
  assert.ok(debut > 0 && fin > debut);
  return html.slice(0, debut) + html.slice(fin + "</template>".length);
}

test("la clé d’API n’est pas dans la page affichée", () => {
  const visible = horsGabarit(page);
  assert.match(page, /<template id="llm-gabarit">/);
  assert.match(page.slice(page.indexOf("llm-gabarit")), /Clé API/);
  assert.doesNotMatch(visible, /Clé API/);
  assert.doesNotMatch(visible, /Réécrire avec un modèle/);
  assert.doesNotMatch(visible, /llm-cle/);
});

test("l’adresse du service est masquée sans ?avance=1", () => {
  assert.match(page, /<div id="recherche-adresse" hidden>/);
  assert.match(page, /id="recherche-auto"/);
  assert.match(page, /id="recherche-lancer"/);
  assert.match(app, /get\("avance"\) === "1"/);
  assert.match(app, /recherche-adresse/);
  assert.match(app, /RECHERCHE_URL_DEFAUT/);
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
