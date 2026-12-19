/**
 * Fait tourner le moteur local d’Alinéa sur les 25 textes de l’étude.
 *
 *   node outils/benchmark-25.mjs           écrit outils/benchmark-25.json
 *   node outils/benchmark-25.mjs --verifier  échoue si le JSON n’est plus à jour
 *
 * Aucun chiffre de l’article ne doit venir d’ailleurs que de cette sortie.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { analyserDocument, chargerTexte } from "../detecteur/lib/analyse.js";
import { TEXTES } from "./textes-benchmark.mjs";

const SORTIE = new URL("./benchmark-25.json", import.meta.url);
const verifier = process.argv.includes("--verifier");

function mots(texte) {
  return (texte.match(/[\p{L}\p{N}]+/gu) || []).length;
}

function mesurer(item) {
  const doc = chargerTexte(`${item.id}.txt`, item.texte).doc;
  const res = analyserDocument(doc, []);
  const passages = res.passagesIa || [];
  return {
    id: item.id,
    categorie: item.categorie,
    titre: item.titre,
    mots: mots(item.texte),
    motsAnalyses: res.motsAnalyses,
    langue: res.langue,
    ia: res.scores.ia,
    iaIndice: res.scores.iaIndice,
    iaCourt: res.scores.iaCourt,
    iaCalcule: res.scores.ia != null || res.scores.iaIndice != null,
    passages: passages.length,
    passagesIa: passages.filter((p) => p.verdict === "ia").length,
    passagesGris: passages.filter((p) => p.niveauHeuristique === "zone grise").length,
    altere: res.scores.altere,
    alterations: (res.alterations || []).map((a) => a.type || a.titre || a.genre || JSON.stringify(a)).slice(0, 6),
    global: res.scores.global,
  };
}

const resultats = TEXTES.map(mesurer);
const json = `${JSON.stringify({ date: "2026-12-19", resultats }, null, 2)}\n`;

if (verifier) {
  const avant = readFileSync(SORTIE, "utf8");
  if (avant !== json) {
    console.error("benchmark-25.json n’est plus à jour. Relancer node outils/benchmark-25.mjs");
    process.exit(1);
  }
} else {
  writeFileSync(SORTIE, json);
  for (const r of resultats) {
    const ia = r.ia == null ? (r.iaIndice == null ? "non calculé" : `indice ${r.iaIndice}`) : `${r.ia} %`;
    console.log(`${r.id}\t${r.categorie}\tmots ${r.mots}\tIA ${ia}\taltéré ${r.altere} %\tpassages ${r.passages} dont IA ${r.passagesIa}`);
  }
}
