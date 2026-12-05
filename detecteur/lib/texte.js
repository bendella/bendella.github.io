/**
 * Mots, phrases, paragraphes, normalisation.
 * Port de `.claude/skills/detection-plagiat-ia/scripts/texte.py`.
 * Les positions sont des index de mots, pour superposer similitudes, IA et altérations.
 */
import { bisectLeft } from "./util.js?v=20261205r11";

const INVIS_CPS = [
  0x00ad, 0x034f, 0x061c, 0x115f, 0x1160, 0x17b4, 0x17b5, 0x180e,
  0x200b, 0x200c, 0x200d, 0x200e, 0x200f,
  0x202a, 0x202b, 0x202c, 0x202d, 0x202e,
  0x2060, 0x2061, 0x2062, 0x2063, 0x2064,
  0x2066, 0x2067, 0x2068, 0x2069,
  0x3164, 0xfeff, 0xffa0,
];

const ESPACE_CPS = [
  0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008,
  0x200a, 0x205f, 0x3000,
];

export const INVISIBLES = new Set(String.fromCodePoint(...INVIS_CPS));
export const ESPACES_SUSPECTS = new Set(String.fromCodePoint(...ESPACE_CPS));

/** Lettres d'autres alphabets qui ressemblent à des lettres latines. */
export const HOMOGLYPHES = {
  "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x",
  "\u0456": "i", "\u0458": "j", "\u0455": "s", "\u0501": "d", "\u04bb": "h", "\u04cf": "l", "\u051b": "q", "\u051d": "w",
  "\u0450": "\u00e8", "\u0451": "\u00eb", "\u0457": "\u00ef",
  "\u0410": "A", "\u0412": "B", "\u0415": "E", "\u041a": "K", "\u041c": "M", "\u041d": "H", "\u041e": "O",
  "\u0420": "P", "\u0421": "C", "\u0422": "T", "\u0425": "X", "\u0423": "Y", "\u0406": "I", "\u0408": "J", "\u0405": "S",
  "\u0500": "D", "\u051a": "Q", "\u051c": "W", "\u04ae": "Y",
  "\u03b1": "a", "\u03bf": "o", "\u03c1": "p", "\u03bd": "v", "\u03b9": "i", "\u03ba": "k", "\u03c5": "u", "\u03c7": "x",
  "\u0391": "A", "\u0392": "B", "\u0395": "E", "\u0396": "Z", "\u0397": "H", "\u0399": "I", "\u039a": "K", "\u039c": "M",
  "\u039d": "N", "\u039f": "O", "\u03a1": "P", "\u03a4": "T", "\u03a5": "Y", "\u03a7": "X",
  "\u0585": "o", "\u057d": "u", "\u0581": "g", "\u0566": "q",
};

function classeRegExp(chars) {
  return chars.replace(/[\\\]\-^]/g, "\\$&");
}

const TOKEN_SOURCE = `[\\p{L}\\p{M}\\p{N}${classeRegExp(String.fromCodePoint(...INVIS_CPS))}]+`;

const STOP_FR = new Set(`a à au aux avec ce ces cet cette ceci cela ça dans de des du elle elles en et être eu il ils je la le les leur leurs lui ma mais me même mes moi mon ne nos notre nous on ou où par pas pour qu que qui sa se ses si son sont sur ta te tes toi ton tu un une vos votre vous y est été sont était étaient sera seront fait faire comme plus moins très tout tous toute toutes aussi ainsi donc car or ni cependant entre sans sous vers chez depuis pendant avant après alors peut peuvent doit doivent cette celui celle ceux celles dont lorsque quand leur afin bien encore déjà`.split(/\s+/));

const STOP_EN = new Set(`a an the and or but if of to in on at by for with from as is are was were be been being this that these those it its he she they them his her their we our you your i me my not no so than then there here which who whom whose what when where why how all any each both more most other some such only own same too very can will just should would could into over under about after before between through during also may might must has have had do does did`.split(/\s+/));

export const ABREVIATIONS = new Set(`m mm mme mlle dr pr st ste etc cf ex fig p pp vol ed éd al art chap n no nº op cit ibid id env approx av apr j.-c jc mr mrs ms prof inc ltd vs e.g i.e eg ie`.split(/\s+/));

const PONCT_FIN = ".!?…";

export function normaliserMot(mot) {
  let s = "";
  for (const c of mot) {
    if (INVISIBLES.has(c)) continue;
    s += HOMOGLYPHES[c] || c;
  }
  s = s.normalize("NFKC").toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
  return s;
}

export function racine(motNorm) {
  return motNorm.length > 6 ? motNorm.slice(0, 6) : motNorm;
}

const STOP_FR_NORM = new Set([...STOP_FR].map(normaliserMot));
STOP_FR_NORM.delete("a");
const STOP_EN_NORM = new Set([...STOP_EN].map(normaliserMot));
STOP_EN_NORM.delete("a");
export const STOPWORDS = new Set([...STOP_FR_NORM, ...STOP_EN_NORM, "a"]);

export function motsContenu(doc, t0, t1) {
  const out = [];
  for (let i = t0; i < t1; i++) {
    const n = doc.norms[i];
    if (n.length > 2 && !STOPWORDS.has(n) && !/^\p{Nd}+$/u.test(n)) out.push(n);
  }
  return out;
}

export function extrait(doc, t0, t1, maxi = 0) {
  if (t0 >= t1 || t0 >= doc.tokens.length) return "";
  let s = doc.texte.slice(doc.tokens[t0][0], doc.tokens[t1 - 1][1]).replace(/\s+/g, " ");
  if (maxi && s.length > maxi) {
    const cut = s.slice(0, maxi);
    const i = cut.lastIndexOf(" ");
    s = `${i > 0 ? cut.slice(0, i) : cut} …`;
  }
  return s;
}

export function phrasesDans(doc, t0, t1) {
  if (!doc._debuts) doc._debuts = doc.phrases.map((p) => p[0]);
  let k = bisectLeft(doc._debuts, t0);
  const res = [];
  while (k < doc.phrases.length && doc.phrases[k][0] < t1) {
    if (doc.phrases[k][1] <= t1) res.push(doc.phrases[k]);
    k += 1;
  }
  return res;
}

function finsDePhrases(texte) {
  const fins = [];
  const re = /[.!?…]+["»”’)\]]*(?=\s+[«"“(\[]?\s*[A-ZÀ-ÖØ-Þ0-9])/gu;
  for (const m of texte.matchAll(re)) {
    const avant = texte.slice(Math.max(0, m.index - 40), m.index);
    const mot = /([\p{L}\p{N}_.\-]+)$/u.exec(avant);
    if (m[0].startsWith(".") && mot) {
      const w = mot[1].toLowerCase().replace(/^\.+|\.+$/g, "");
      if (ABREVIATIONS.has(w) || (w.length === 1 && /^\p{L}$/u.test(w))) continue;
    }
    fins.push(m.index + m[0].length);
  }
  return fins;
}

export function construire(nom, texte, masques = [], meta = {}) {
  const doc = {
    nom,
    texte,
    masques,
    meta: { ...meta },
    tokens: [],
    norms: [],
    phrases: [],
    paragraphes: [],
  };
  const cache = masques.length ? new Uint8Array(texte.length) : null;
  for (const [c0, c1] of masques) cache.fill(1, Math.max(0, c0), Math.min(texte.length, c1));
  const re = new RegExp(TOKEN_SOURCE, "gu");
  for (const m of texte.matchAll(re)) {
    let mot = m[0];
    if (cache) {
      let s = "";
      for (let k = 0; k < mot.length; k++) if (!cache[m.index + k]) s += mot[k];
      mot = s;
    }
    const n = normaliserMot(mot);
    if (n) {
      doc.tokens.push([m.index, m.index + m[0].length]);
      doc.norms.push(n);
    }
  }
  const starts = doc.tokens.map((t) => t[0]);
  const tokIndex = (pos) => bisectLeft(starts, pos);
  const sep = /\n\s*\n/.test(texte) ? /\n\s*\n/g : /\n/g;
  const bornes = [];
  let debut = 0;
  for (const m of texte.matchAll(sep)) {
    bornes.push([debut, m.index]);
    debut = m.index + m[0].length;
  }
  bornes.push([debut, texte.length]);
  for (const [c0, c1] of bornes) {
    const t0 = tokIndex(c0);
    const t1 = tokIndex(c1);
    if (t1 > t0) doc.paragraphes.push([t0, t1]);
  }
  const coupures = new Set([doc.tokens.length]);
  for (const p of finsDePhrases(texte)) coupures.add(tokIndex(p));
  for (const [a] of doc.paragraphes) coupures.add(a);
  const cuts = [...coupures].sort((a, b) => a - b);
  let prec = 0;
  for (const c of cuts) {
    if (c > prec) {
      doc.phrases.push([prec, c]);
      prec = c;
    }
  }
  return doc;
}

export function detecterLangue(doc) {
  let fr = 0;
  let en = 0;
  for (const n of doc.norms) {
    if (STOP_FR_NORM.has(n)) fr += 1;
    if (STOP_EN_NORM.has(n)) en += 1;
  }
  const total = Math.max(1, doc.norms.length);
  if (Math.max(fr, en) / total < 0.12) return "autre";
  return fr >= en ? "fr" : "en";
}

export function estTitre(doc, t0, t1) {
  if (t1 - t0 >= 14) return false;
  const fin = doc.texte.slice(doc.tokens[t0][0], doc.tokens[t1 - 1][1] + 3).trimEnd();
  const finP = `${PONCT_FIN}»”"`;
  return ![...finP].some((c) => fin.endsWith(c));
}

const RE_BIBLIO = /^(?:[divxlc]+\s*[.)\-–]\s*)?(bibliographie|references?(?: bibliographiques)?|webographie|sitographie|sources(?: et references| bibliographiques)?|liste des references|ouvrages cites|works cited|bibliography)\s*:?$/;
const RE_ANNEXE = /^(?:[divxlc]+\s*[.)\-–]\s*)?(annexes?|appendix|appendices)\b/;

export function zoneBibliographie(doc) {
  const n = doc.paragraphes.length;
  for (let k = Math.floor(n / 2); k < n; k++) {
    const [t0, t1] = doc.paragraphes[k];
    if (t1 - t0 > 5) continue;
    const titre = doc.norms.slice(t0, t1).join(" ");
    if (!RE_BIBLIO.test(titre)) continue;
    let fin = doc.tokens.length;
    for (let k2 = k + 1; k2 < n; k2++) {
      const [a0, a1] = doc.paragraphes[k2];
      if (a1 - a0 <= 6 && RE_ANNEXE.test(doc.norms.slice(a0, a1).join(" "))) {
        fin = a0;
        break;
      }
    }
    return [t0, fin];
  }
  return null;
}

const RE_CITATIONS = [
  /«[^»]{1,3000}»/g,
  /“[^”]{1,3000}”/g,
  /„[^“”]{1,3000}[“”]/g,
  /"[^"\n]{1,3000}"/g,
];

export function zonesCitations(doc, miniMots = 3) {
  const zones = [];
  const starts = doc.tokens.map((t) => t[0]);
  for (const rx of RE_CITATIONS) {
    const re = new RegExp(rx.source, rx.flags);
    for (const m of doc.texte.matchAll(re)) {
      let t0 = bisectLeft(starts, m.index);
      let t1 = t0;
      while (t1 < doc.tokens.length && doc.tokens[t1][1] <= m.index + m[0].length) t1 += 1;
      if (t1 - t0 >= miniMots) zones.push([t0, t1]);
    }
  }
  zones.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const fusion = [];
  for (const z of zones) {
    if (fusion.length && z[0] <= fusion[fusion.length - 1][1]) {
      fusion[fusion.length - 1][1] = Math.max(fusion[fusion.length - 1][1], z[1]);
    } else fusion.push([z[0], z[1]]);
  }
  return fusion;
}

/** Retire les lignes « URL: », « TITRE: », « TYPE: » en tête d'un texte brut. */
export function lireEntete(texte) {
  const meta = {};
  let t = texte;
  for (;;) {
    const m = /^\s*(URL|TITRE|TYPE)\s*:[ \t]*(.*)\r?\n/.exec(t);
    if (!m) break;
    meta[m[1].toLowerCase()] = m[2].trim();
    t = t.slice(m.index + m[0].length);
  }
  return { texte: t, meta };
}

export function documentDepuisTexte(nom, brut, masques = [], meta = {}) {
  const normalise = String(brut).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const { texte, meta: entete } = lireEntete(normalise);
  return construire(nom, texte, masques, { ...meta, ...entete });
}
