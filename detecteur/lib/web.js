/**
 * Une page renvoyée par la recherche ne devient une source que si le fragment
 * y est retrouvé avec le même découpage que le moteur de similitudes.
 */
import { trouverPhrase } from "./similitudes.js?v=20261205r10";
import { construire, normaliserMot } from "./texte.js?v=20261205r10";

export const RECHERCHE_URL_DEFAUT = "https://bendella-github-io.vercel.app/api/recherche";

export function fragmentDansTexte(fragment, texte) {
  const doc = construire("page", String(texte || ""));
  const mots = [];
  for (const m of String(fragment || "").matchAll(/[\p{L}\p{N}]+/gu)) {
    const n = normaliserMot(m[0]);
    if (n) mots.push(n);
  }
  if (mots.length < 8) return false;
  return trouverPhrase(doc, mots) != null;
}

export function classerPages(fragment, pages) {
  const retenues = [];
  const nonVerifiees = [];
  for (const page of pages || []) {
    if (page?.url && page.texte && fragmentDansTexte(fragment, page.texte)) retenues.push(page);
    else {
      nonVerifiees.push({
        url: page?.url || "",
        titre: page?.titre || "",
        fragment,
        raison: page?.erreur || "la phrase n’a pas été retrouvée dans le texte lu",
      });
    }
  }
  return { retenues, nonVerifiees };
}
