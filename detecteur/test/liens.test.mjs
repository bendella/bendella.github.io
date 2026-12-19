/**
 * Chaque lien interne des pages françaises et anglaises doit viser un fichier
 * réellement présent. Les ancres et les adresses externes sont ignorées.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const RACINE = new URL("../../", import.meta.url).pathname;

function pages(dir, acc = []) {
  for (const nom of readdirSync(dir)) {
    if ([".git", "node_modules", "vendor", "test", "outils", "traductions", "api", ".claude", "assets"].includes(nom)) continue;
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) pages(chemin, acc);
    else if (nom.endsWith(".html")) acc.push(chemin);
  }
  return acc;
}

function fichierPour(cheminUrl) {
  const relatif = cheminUrl.replace(/^\//, "");
  const candidats = relatif.endsWith("/") || relatif === ""
    ? [join(RACINE, relatif, "index.html")]
    : [join(RACINE, relatif), join(RACINE, relatif, "index.html")];
  return candidats.find((c) => existsSync(c) && statSync(c).isFile());
}

test("les liens internes des pages françaises et anglaises aboutissent", () => {
  const manquants = [];
  for (const fichier of pages(RACINE)) {
    const html = readFileSync(fichier, "utf8");
    const depuis = fichier.slice(RACINE.length);
    for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
      const brut = m[1];
      if (/^(https?:|mailto:|tel:|data:|#|\/\/)/.test(brut)) continue;
      const url = new URL(brut, "https://detecteuriaplagiat.com/" + depuis);
      if (!fichierPour(url.pathname)) manquants.push(`${depuis} -> ${brut}`);
    }
  }
  assert.deepEqual(manquants, []);
});
