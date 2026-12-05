/**
 * Textes altérés : homoglyphes, caractères invisibles, espaces exotiques,
 * lettres espacées, texte masqué dans un .docx.
 * Port de `scripts/alteration.py`.
 */
import { bisectLeft, bisectRight } from "./util.js?v=20261205r10";
import { LANGUE, t } from "./i18n.js?v=20261205r10";
import { ESPACES_SUSPECTS, HOMOGLYPHES, INVISIBLES } from "./texte.js?v=20261205r10";

const LIGATURES = new Set("\uFB00\uFB01\uFB02\uFB03\uFB04\uFB05\uFB06");

const NOMS = new Map([
  [0x00ad, "trait d'union conditionnel (U+00AD)"],
  [0x034f, "liant de graphème (U+034F)"],
  [0x061c, "marque de lettre arabe (U+061C)"],
  [0x115f, "remplissage hangul (U+115F)"],
  [0x1160, "remplissage hangul (U+1160)"],
  [0x17b4, "voyelle khmère invisible (U+17B4)"],
  [0x17b5, "voyelle khmère invisible (U+17B5)"],
  [0x180e, "séparateur de voyelle mongol (U+180E)"],
  [0x200b, "espace sans chasse (U+200B)"],
  [0x200c, "antiliant sans chasse (U+200C)"],
  [0x200d, "liant sans chasse (U+200D)"],
  [0x200e, "marque gauche-à-droite (U+200E)"],
  [0x200f, "marque droite-à-gauche (U+200F)"],
  [0x202a, "enrobage gauche-à-droite (U+202A)"],
  [0x202b, "enrobage droite-à-gauche (U+202B)"],
  [0x202c, "fin d'enrobage directionnel (U+202C)"],
  [0x202d, "forçage gauche-à-droite (U+202D)"],
  [0x202e, "forçage droite-à-gauche (U+202E)"],
  [0x2060, "gluon de mots (U+2060)"],
  [0x2061, "application de fonction invisible (U+2061)"],
  [0x2062, "multiplication invisible (U+2062)"],
  [0x2063, "séparateur invisible (U+2063)"],
  [0x2064, "addition invisible (U+2064)"],
  [0x2066, "isolant gauche-à-droite (U+2066)"],
  [0x2067, "isolant droite-à-gauche (U+2067)"],
  [0x2068, "isolant premier fort (U+2068)"],
  [0x2069, "fin d'isolant (U+2069)"],
  [0x3164, "remplissage hangul (U+3164)"],
  [0xfeff, "espace insécable sans chasse (U+FEFF)"],
  [0xffa0, "remplissage hangul demi-chasse (U+FFA0)"],
  [0x2000, "cadratin demi (U+2000)"],
  [0x2001, "cadratin (U+2001)"],
  [0x2002, "espace demi-cadratin (U+2002)"],
  [0x2003, "espace cadratin (U+2003)"],
  [0x2004, "espace tiers de cadratin (U+2004)"],
  [0x2005, "espace quart de cadratin (U+2005)"],
  [0x2006, "espace sixième de cadratin (U+2006)"],
  [0x2007, "espace tabulaire (U+2007)"],
  [0x2008, "espace de ponctuation (U+2008)"],
  [0x200a, "espace ultrafine (U+200A)"],
  [0x205f, "espace mathématique moyenne (U+205F)"],
  [0x3000, "espace idéographique (U+3000)"],
]);

const SCRIPT_RE = [
  ["LATIN", /^\p{Script=Latin}$/u],
  ["CYRILLIC", /^\p{Script=Cyrillic}$/u],
  ["GREEK", /^\p{Script=Greek}$/u],
  ["ARMENIAN", /^\p{Script=Armenian}$/u],
];

function ecriture(c) {
  for (const [nom, re] of SCRIPT_RE) if (re.test(c)) return nom;
  return "?";
}

function capitaliser(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;
}

function nomCar(c) {
  const o = c.codePointAt(0);
  const code = `U+${o.toString(16).toUpperCase().padStart(4, "0")}`;
  // Les noms des caractères ne sont écrits qu’en français : ailleurs, le code suffit.
  return (LANGUE === "fr" && NOMS.get(o)) || code;
}

function lettre(c) {
  return /^\p{L}$/u.test(c);
}

const ESPACEES = /(?<![\p{L}\p{N}_])(?:[\p{L}] ){4,}[\p{L}](?![\p{L}\p{N}_])/gu;

export function analyserAlterations(doc, langue) {
  const constats = [];
  const alteres = new Set();
  const alphabetLatin = langue === "fr" || langue === "en" || langue === "autre";
  doc.tokens.forEach(([a, b], i) => {
    const mot = doc.texte.slice(a, b);
    const chars = [...mot];
    const invis = chars.filter((c) => INVISIBLES.has(c));
    if (invis.length) {
      alteres.add(i);
      const noms = [...new Set(invis.map(nomCar))].sort();
      constats.push({
        type: "caractère invisible",
        mot: i,
        detail: t("« {mot} » contient {noms}", { mot, noms: noms.join(", ") }),
      });
    }
    const lettres = chars.filter(lettre);
    const faux = lettres.filter((c) => HOMOGLYPHES[c]);
    if (faux.length) {
      const latines = lettres.filter((c) => ecriture(c) === "LATIN");
      const toutSosie = lettres.length >= 2 && faux.length === lettres.length;
      if (latines.length || (alphabetLatin && toutSosie)) {
        alteres.add(i);
        const ecr = [...new Set(faux.map((c) => capitaliser(ecriture(c))))].sort();
        constats.push({
          type: "lettres d'un autre alphabet",
          mot: i,
          detail: t("« {mot} » (lu comme « {lu} ») : {n} lettre(s) {ecr} déguisée(s) en latin", { mot, lu: doc.norms[i], n: faux.length, ecr: ecr.join("/") }),
        });
      }
    }
    const exot = chars.filter((c) => {
      if (!lettre(c) || LIGATURES.has(c)) return false;
      const o = c.codePointAt(0);
      return (o >= 0xff00 && o <= 0xffef) || (o >= 0x1d400 && o <= 0x1d7ff);
    });
    if (exot.length) {
      alteres.add(i);
      constats.push({
        type: "lettres de style Unicode",
        mot: i,
        detail: t("« {mot} » utilise des lettres pleine chasse ou mathématiques", { mot }),
      });
    }
  });

  const starts = doc.tokens.map((t) => t[0]);
  if (doc.tokens.length) {
    const classe = [...ESPACES_SUSPECTS].map((c) => c.replace(/[\\\]\-^]/g, "\\$&")).join("");
    const re = new RegExp(`[${classe}]`, "g");
    for (const m of doc.texte.matchAll(re)) {
      const i = Math.min(bisectLeft(starts, m.index), doc.tokens.length - 1);
      if (i >= 0) {
        alteres.add(i);
        const mot = doc.texte.slice(doc.tokens[i][0], doc.tokens[i][1]);
        constats.push({
          type: "espace inhabituel",
          mot: i,
          detail: t("{car} près de « {mot} »", { car: nomCar(m[0]), mot }),
        });
      }
    }
  }

  const reEsp = new RegExp(ESPACEES.source, "gu");
  for (const m of doc.texte.matchAll(reEsp)) {
    const i0 = bisectLeft(starts, m.index);
    const i1 = bisectLeft(starts, m.index + m[0].length);
    for (let i = i0; i < i1; i++) alteres.add(i);
    constats.push({ type: "lettres espacées", mot: i0, detail: `« ${m[0]} »` });
  }

  for (const [c0, c1, raison] of doc.masques) {
    const i0 = Math.max(0, bisectRight(starts, c0) - 1);
    const i1 = bisectLeft(starts, c1);
    let touches = [];
    for (let i = i0; i < Math.max(i1, i0 + 1); i++) {
      if (i < doc.tokens.length && doc.tokens[i][0] < c1 && doc.tokens[i][1] > c0) touches.push(i);
    }
    if (!touches.length && i0 < doc.tokens.length) touches = [Math.min(i1, doc.tokens.length - 1)];
    for (const i of touches) alteres.add(i);
    constats.push({
      type: raison,
      mot: touches.length ? touches[0] : i0,
      detail: t("texte caché « {texte} »", { texte: doc.texte.slice(c0, c1).slice(0, 60) }),
    });
  }

  constats.sort((a, b) => a.mot - b.mot);
  return { constats, alteres };
}

export function phrasesAlterees(doc, alteres) {
  return doc.phrases.filter(([a, b]) => {
    for (let i = a; i < b; i++) if (alteres.has(i)) return true;
    return false;
  });
}
