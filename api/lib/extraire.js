/** Extraction du texte principal d'une page HTML, sans dépendance. */

const BALISES_IGNOREES = ["script", "style", "noscript", "svg", "canvas", "iframe", "nav", "header", "footer", "form", "aside", "template"];

const ENTITES = {
  nbsp: " ", lt: "<", gt: ">", quot: '"', apos: "'", amp: "&",
  agrave: "à", aacute: "á", acirc: "â", ccedil: "ç", egrave: "è", eacute: "é",
  ecirc: "ê", euml: "ë", icirc: "î", iuml: "ï", ocirc: "ô", oelig: "œ",
  ugrave: "ù", ucirc: "û", laquo: "«", raquo: "»", hellip: "…", ndash: "–", mdash: "—",
};

export function decoderEntites(s) {
  return String(s)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (tout, nom) => (nom.toLowerCase() in ENTITES ? ENTITES[nom.toLowerCase()] : tout))
    .replace(/&amp;/gi, "&");
}

function retirerBalises(html, nom) {
  return html.replace(new RegExp(`<${nom}\\b[^>]*>[\\s\\S]*?</${nom}>`, "gi"), " ");
}

function zonePrincipale(html) {
  const article = /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(html);
  if (article && article[1].replace(/<[^>]+>/g, "").trim().length > 180) return article[1];
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(html);
  if (main && main[1].replace(/<[^>]+>/g, "").trim().length > 180) return main[1];
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  return body ? body[1] : html;
}

export function extraireTexteHtml(html, max = 50_000) {
  let s = zonePrincipale(String(html || ""));
  for (const nom of BALISES_IGNOREES) s = retirerBalises(s, nom);
  s = s.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|h[1-6]|li|tr|blockquote|section)>/gi, "\n\n");
  s = decoderEntites(s.replace(/<[^>]+>/g, " "));
  s = s.replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/\n[ \t]*\n([ \t]*\n)+/g, "\n\n").trim();
  if (s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, "");
  return s;
}

/** Comparaison souple : casse, accents et ponctuation neutralisés. */
export function normaliserPourRecherche(s) {
  return String(s || "")
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function fragmentPresent(fragment, texte) {
  const f = normaliserPourRecherche(fragment);
  if (f.split(" ").filter(Boolean).length < 8) return false;
  return normaliserPourRecherche(texte).includes(f);
}
