/**
 * Lecture .txt, .md, .html, .docx et .pdf dans le navigateur.
 * Le .docx conserve le texte blanc, masqué ou minuscule (comme le script Python).
 * Le PDF passe par PDF.js (Mozilla), embarqué avec la page.
 */
import { chargerTexte } from "./analyse.js?v=20261205r11";
import { construire, lireEntete } from "./texte.js?v=20261205r11";
import { lireZip } from "./zip.js?v=20261205r11";
import { t } from "./i18n.js?v=20261205r11";

function decodeXml(s) {
  return String(s ?? "")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function raisonMasque(runXml) {
  const rpr = /<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/.exec(runXml);
  if (!rpr) return "";
  const x = rpr[1];
  if (/<w:vanish\b/.test(x) || /<w:specVanish\b/.test(x)) return "texte masqué (attribut Word)";
  const col = /<w:color\b[^>]*\bw:val="([0-9A-Fa-f]+)"/.exec(x);
  if (col && ["FFFFFF", "FFFFFE", "FEFEFE"].includes(col[1].toUpperCase())) {
    const surl = /<w:highlight\b[^>]*\bw:val="([^"]+)"/.exec(x);
    const shd = /<w:shd\b[^>]*\bw:fill="([^"]+)"/.exec(x);
    const fondSombre = (surl && !["none", "white"].includes((surl[1] || "").toLowerCase()))
      || (shd && !["auto", "ffffff"].includes((shd[1] || "").toLowerCase()));
    if (!fondSombre) return "texte en police blanche";
  }
  const sz = /<w:sz\b[^>]*\bw:val="(\d+)"/.exec(x);
  if (sz && Number(sz[1]) <= 3) return "texte en police minuscule";
  return "";
}

function textesDuRun(runXml) {
  let out = "";
  // <w:t/> vide est ignoré ; <w:tab/> commence aussi par « <w:t » : on le
  // reconnaît d'abord, sinon m[1] est vide et la lecture plante.
  const re = /<w:t(?:\s[^>]*[^/>])?>([\s\S]*?)<\/w:t>|<w:t(?:\s[^>]*)?\/>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>|<w:cr\b[^>]*\/>/g;
  for (const m of runXml.matchAll(re)) {
    if (m[0].startsWith("<w:tab")) out += "\t";
    else if (m[0].startsWith("<w:br") || m[0].startsWith("<w:cr")) out += "\n";
    else if (m[1] != null) out += decodeXml(m[1]);
  }
  return out;
}

export function extraireXmlDocx(xml) {
  let texte = "";
  const masques = [];
  const paras = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
  for (const p of paras) {
    const runs = p.match(/<w:r\b[\s\S]*?<\/w:r>/g) || [];
    for (const r of runs) {
      const raison = raisonMasque(r);
      const t = textesDuRun(r);
      if (raison && t.trim()) masques.push([texte.length, texte.length + t.length, raison]);
      texte += t;
    }
    texte += "\n\n";
  }
  return { texte, masques };
}

/**
 * Le document principal n'est pas toujours word/document.xml : Word en ligne
 * et certains convertisseurs écrivent word/document2.xml. Le vrai nom est
 * donné par _rels/.rels.
 */
function documentPrincipal(files) {
  const rels = files["_rels/.rels"];
  if (rels) {
    const xml = new TextDecoder("utf-8").decode(rels);
    for (const m of xml.matchAll(/<Relationship\b[^>]*>/g)) {
      if (!/Type="[^"]*\/officeDocument"/.test(m[0])) continue;
      const cible = /Target="([^"]+)"/.exec(m[0]);
      if (!cible) continue;
      const nom = cible[1].replace(/^\.?\//, "");
      if (files[nom]) return nom;
    }
  }
  if (files["word/document.xml"]) return "word/document.xml";
  return Object.keys(files).find((n) => /^word\/document\d*\.xml$/.test(n)) || null;
}

export async function extraireDocx(buffer) {
  // Seuls les XML et les relations servent : les images ne sont pas décompressées.
  const files = await lireZip(buffer, (nom) => /\.(xml|rels)$/i.test(nom));
  const principal = documentPrincipal(files);
  if (!principal) throw new Error(t("Ce fichier .docx ne contient pas de document lisible."));
  let texte = "";
  const masques = [];
  for (const nom of [principal, "word/footnotes.xml", "word/endnotes.xml"]) {
    if (!files[nom]) continue;
    const xml = new TextDecoder("utf-8").decode(files[nom]);
    const part = extraireXmlDocx(xml);
    const shift = texte.length;
    texte += part.texte;
    for (const [a, b, r] of part.masques) masques.push([a + shift, b + shift, r]);
  }
  return { texte: texte.replace(/\r\n/g, "\n").replace(/\r/g, "\n"), masques };
}

function decodeHtml(s) {
  return s
    .replace(/&#x([0-9a-fA-F]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

export function extraireHtml(brut) {
  const sans = brut
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|section|article)>/gi, "\n\n");
  const texte = decodeHtml(sans.replace(/<[^>]+>/g, " "));
  return texte.replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/\n[ \t]*\n([ \t]*\n)+/g, "\n\n").trim();
}

function reflowPdf(texte) {
  const lignes = texte.split(/\n/).map((l) => l.trim());
  const longueurs = lignes.filter(Boolean).map((l) => l.length).sort((a, b) => a - b);
  if (!longueurs.length) return texte;
  const mediane = longueurs[Math.floor(longueurs.length / 2)];
  const fin = /[.!?:;»"”)]$/;
  const sortie = [];
  let courant = "";
  const vider = () => {
    if (courant) sortie.push(courant);
    courant = "";
  };
  for (const l of lignes) {
    if (!l) {
      vider();
      continue;
    }
    const court = l.length < 0.6 * mediane;
    if (court && !fin.test(l) && (!courant || fin.test(courant))) {
      vider();
      sortie.push(l);
      continue;
    }
    if (courant.endsWith("-") && !courant.endsWith(" -")) courant = courant.slice(0, -1) + l;
    else courant = (courant ? `${courant} ${l}` : l).trim();
    if (fin.test(l) && l.length < 0.85 * mediane) vider();
  }
  vider();
  return sortie.join("\n\n");
}

function itemsEnLignes(items) {
  const rows = [];
  for (const it of items) {
    const str = it.str || "";
    if (!str.trim()) continue;
    const y = it.transform ? it.transform[5] : rows.length;
    const x = it.transform ? it.transform[4] : 0;
    let row = rows.find((r) => Math.abs(r.y - y) < 2.5);
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x, str, w: it.width || 0 });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => {
    r.parts.sort((a, b) => a.x - b.x);
    let s = "";
    let fin = null;
    for (const p of r.parts) {
      if (fin != null && p.x - fin > 1.5 && !p.str.startsWith(" ") && !s.endsWith(" ")) s += " ";
      s += p.str;
      fin = p.x + (p.w || 0);
    }
    return s.trim();
  }).join("\n");
}

let pdfjsPromise = null;

async function pdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("../vendor/pdfjs/pdf.min.js?v=20261205r11").then(() => {
      const lib = globalThis.pdfjsLib;
      if (!lib) throw new Error(t("Lecteur PDF indisponible."));
      lib.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.js?v=20261205r11", import.meta.url).href;
      return lib;
    });
  }
  return pdfjsPromise;
}

export async function extrairePdf(buffer) {
  const lib = await pdfjs();
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let doc;
  try {
    doc = await lib.getDocument({ data, isEvalSupported: false, useSystemFonts: true }).promise;
  } catch {
    throw new Error(t("Ce PDF n'a pas pu être lu. Collez le texte, ou déposez un .docx ou un .txt."));
  }
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const contenu = await page.getTextContent();
    pages.push(itemsEnLignes(contenu.items));
  }
  const texte = reflowPdf(pages.join("\n\n")).trim();
  if (!texte) {
    throw new Error(t("Ce PDF ne contient pas de texte sélectionnable (souvent un scan). Collez le texte, ou déposez un .docx ou un .txt."));
  }
  return texte;
}

export function decoderTexte(buffer) {
  const octets = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(octets);
  } catch {
    return new TextDecoder("windows-1252").decode(octets);
  }
}

function extension(nom) {
  const m = /\.([a-z0-9]+)$/i.exec(nom || "");
  return m ? `.${m[1].toLowerCase()}` : "";
}

/** Objet source prêt pour l'analyse, quel que soit le format. */
export async function ouvrirFichier(nom, buffer) {
  const ext = extension(nom);
  if (ext === ".docx") {
    const { texte, masques } = await extraireDocx(buffer);
    const doc = construire(nom, texte, masques, {});
    return { nom, type: "local", doc, url: "", titre: "" };
  }
  if (ext === ".pdf") {
    const texte = await extrairePdf(buffer);
    const doc = construire(nom, texte, [], {});
    return { nom, type: "local", doc, url: "", titre: "" };
  }
  if (ext === ".doc" || ext === ".odt" || ext === ".rtf") {
    throw new Error(t("Les fichiers {ext} ne sont pas lus. Dans Word ou LibreOffice : Fichier › Enregistrer sous › Document Word (.docx). Vous pouvez aussi copier-coller le texte.", { ext }));
  }
  if (![".txt", ".md", ".html", ".htm", ""].includes(ext)) {
    throw new Error(t("Format non lu. Utilisez un .txt, un .docx ou un .pdf."));
  }
  const brut = decoderTexte(buffer);
  if (ext === ".html" || ext === ".htm") {
    const { texte, meta } = lireEntete(brut);
    const titreBalise = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(brut);
    if (titreBalise && !meta.titre) meta.titre = decodeHtml(titreBalise[1]).replace(/\s+/g, " ").trim();
    const doc = construire(nom, extraireHtml(texte), [], meta);
    const type = doc.meta.type || (doc.meta.url ? "web" : "local");
    return { nom, type, doc, url: doc.meta.url || "", titre: doc.meta.titre || "" };
  }
  return chargerTexte(nom, brut);
}
