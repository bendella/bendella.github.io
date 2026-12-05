/** Liste les textes des pages françaises à traduire : node outils/extraire-textes.mjs */
import { readFileSync } from "node:fs";
import { parcourir } from "./html-textes.mjs";
import { PAGES } from "./pages.mjs";

const vus = new Set();
for (const page of PAGES) {
  parcourir(readFileSync(new URL(`../${page}`, import.meta.url), "utf8"), (cle) => {
    vus.add(cle);
    return cle;
  });
}
console.log(JSON.stringify([...vus], null, 1));
