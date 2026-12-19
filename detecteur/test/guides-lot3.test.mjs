/**
 * Les huit guides français du lot 3 : longueur, JSON-LD, et absence de version anglaise.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const GUIDES = [
  "score-detection-ia-interpretation.html",
  "faux-positifs-detection-ia.html",
  "etudiant-accuse-ia-a-tort.html",
  "plagiat-similitude-ia-differences.html",
  "paraphrase-honnete-sans-plagiat.html",
  "declarer-usage-ia-memoire.html",
  "guide-enseignants-evaluation-ia.html",
  "tournures-lourdes-francais.html",
];

function mots(html) {
  const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
  const texte = main.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ");
  return (texte.match(/[\wÀ-ÿ’']+/g) || []).length;
}

test("les huit nouveaux guides sont français, signés Alinéa, et assez longs", () => {
  const index = readFileSync(new URL("../../guides/index.html", import.meta.url), "utf8");
  const plan = readFileSync(new URL("../../sitemap.xml", import.meta.url), "utf8");
  for (const nom of GUIDES) {
    const html = readFileSync(new URL(`../../guides/${nom}`, import.meta.url), "utf8");
    const n = mots(html);
    assert.ok(n >= 1000 && n <= 1300, `${nom} : ${n} mots`);
    assert.match(html, /"@type": "Article"/);
    assert.match(html, /"@type": "FAQPage"/);
    assert.match(html, /"name": "Alinéa"/);
    assert.equal((html.match(/<details class="question">/g) || []).length >= 4, true, nom);
    assert.match(html, new RegExp(`rel="canonical" href="https://detecteuriaplagiat.com/guides/${nom}"`));
    assert.doesNotMatch(html, new RegExp(`hreflang="en" href="https://detecteuriaplagiat.com/en/guides/${nom}"`));
    assert.equal(existsSync(new URL(`../../en/guides/${nom}`, import.meta.url)), false, nom);
    assert.match(index, new RegExp(`href="${nom}"`));
    assert.match(plan, new RegExp(`https://detecteuriaplagiat.com/guides/${nom}`));
    assert.doesNotMatch(plan, new RegExp(`https://detecteuriaplagiat.com/en/guides/${nom}`));
    assert.match(html, /detecteur\//);
    assert.match(html, /a-propos\.html|test-detecteur-ia-25-textes\.html|score-detection-ia-interpretation\.html|citer-ses-sources\.html|ameliorer-le-style\.html/);
  }
});
