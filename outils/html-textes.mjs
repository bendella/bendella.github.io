/**
 * Découpe une page HTML en morceaux de texte traduisibles.
 * Partagé par l'extracteur (liste des textes) et le générateur de pages.
 */
const ATTRS = ["content", "data-suffix", "title", "alt", "aria-label", "placeholder"];
const META_TRADUITS = /^(description|og:title|og:description|og:image:alt|twitter:title|twitter:description)$/;

export function normaliser(s) {
  return s.replace(/\s+/g, " ").trim();
}

function aDesLettres(s) {
  return /\p{L}/u.test(s.replace(/&[a-z#0-9]+;/gi, ""));
}

/**
 * Appelle remplacer(cle) pour chaque texte traduisible et renvoie la page
 * reconstruite. remplacer renvoie la traduction (ou la clé telle quelle).
 */
export function parcourir(html, remplacer) {
  let sortie = "";
  let i = 0;
  let dansScript = null;
  const re = /<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>/g;
  let m;
  while ((m = re.exec(html))) {
    const texte = html.slice(i, m.index);
    sortie += dansScript ? traiterScript(texte, dansScript, remplacer) : traiterTexte(texte, remplacer);
    let balise = m[0];
    const nom = (/^<\/?([a-zA-Z0-9]+)/.exec(balise) || [])[1]?.toLowerCase();
    if (balise.startsWith("<!--")) {
      sortie += balise;
    } else if (balise.startsWith("</")) {
      if (nom === "script" || nom === "style") dansScript = null;
      sortie += balise;
    } else {
      if (nom === "script") dansScript = /application\/ld\+json/.test(balise) ? "json" : "code";
      if (nom === "style") dansScript = "code";
      sortie += traiterBalise(balise, nom, remplacer);
    }
    i = m.index + m[0].length;
  }
  sortie += traiterTexte(html.slice(i), remplacer);
  return sortie;
}

/** Traduit une valeur en gardant ses espaces de début et de fin. */
function avecEspaces(v, remplacer) {
  return /^\s*/.exec(v)[0] + remplacer(normaliser(v)) + /\s*$/.exec(v)[0];
}

function traiterTexte(texte, remplacer) {
  if (!aDesLettres(texte)) return texte;
  const cle = normaliser(texte);
  const debut = /^\s*/.exec(texte)[0];
  const fin = /\s*$/.exec(texte)[0];
  return debut + remplacer(cle) + fin;
}

function traiterScript(texte, type, remplacer) {
  if (type !== "json") return texte;
  return texte.replace(/("(?:description|alternateName|name|text|headline)"\s*:\s*")([^"]+)(")/g, (_, a, v, b) => a + remplacer(v) + b);
}

function traiterBalise(balise, nom, remplacer) {
  if (nom === "meta") {
    const n = /(?:name|property)="([^"]+)"/.exec(balise);
    if (!n || !META_TRADUITS.test(n[1])) {
      return balise.replace(/(data-suffix=")([^"]*)(")/, (_, a, v, b) => a + (aDesLettres(v) ? avecEspaces(v, remplacer) : v) + b);
    }
  }
  return balise.replace(/\s([a-z-]+)="([^"]*)"/g, (tout, attr, v) => {
    if (!ATTRS.includes(attr) || !aDesLettres(v)) return tout;
    if (attr === "content" && nom !== "meta") return tout;
    return ` ${attr}="${avecEspaces(v, remplacer)}"`;
  });
}
