/**
 * Passages « potentiellement générés par IA ».
 * Port de `scripts/ia.py`. Les poids sont réglés à la main, pas calibrés :
 * le score est un indice de tri, pas une probabilité.
 */
import { mean, pstdev, pyRe, round, toutes } from "./util.js?v=20261205r10";
import { estTitre, extrait, phrasesDans } from "./texte.js?v=20261205r10";

export const MIN_MOTS_DOCUMENT = 50;
const MOTS_PASSAGE_MIN = 40;
const MOTS_PASSAGE_MAX = 180;
export const SEUIL_IA = 0.55;
export const SEUIL_GRIS = 0.4;

const TICS_SRC = {
  fr: [
    String.raw`il (?:est|semble) (?:important|essentiel|crucial|primordial|fondamental|n[ée]cessaire) de (?:noter|souligner|rappeler|comprendre|mentionner|pr[ée]ciser)`,
    String.raw`il convient de (?:noter|souligner|rappeler|mentionner|pr[ée]ciser)`,
    String.raw`il est [àa] noter que`,
    String.raw`jou(?:e|ent|ant) un r[ôo]le (?:crucial|essentiel|cl[ée]|majeur|central|primordial|d[ée]terminant|fondamental|pr[ée]pond[ée]rant)`,
    String.raw`en constante [ée]volution`,
    String.raw`en perp[ée]tuelle [ée]volution`,
    String.raw`[àa] l['’][èe]re (?:du num[ée]rique|num[ée]rique|de l['’]intelligence artificielle|moderne)`,
    String.raw`dans (?:un monde|une soci[ée]t[ée]|un contexte) (?:en|o[ùu]|de plus en plus)`,
    String.raw`\ben (?:conclusion|r[ée]sum[ée]|somme)\b\s*,`,
    String.raw`un (?:large|vaste) (?:[ée]ventail|panel)`,
    String.raw`une (?:myriade|pl[ée]thore|panoplie) de`,
    String.raw`tout en (?:garantissant|assurant|pr[ée]servant|favorisant|tenant compte)`,
    String.raw`non seulement\b.{0,120}\bmais (?:aussi|[ée]galement)`,
    String.raw`s['’]inscri(?:t|vent) dans (?:une|la|le) (?:d[ée]marche|logique|dynamique|perspective|volont[ée])`,
    String.raw`(?:v[ée]ritable|r[ée]el) (?:levier|atout|pilier|moteur|catalyseur)`,
    String.raw`(?:enjeux?|d[ée]fis?) (?:majeurs?|cruciaux|consid[ée]rables|importants)`,
    String.raw`ouvr(?:e|ent|ant) la voie [àa]`,
    String.raw`(?:approche|vision) (?:holistique|globale et int[ée]gr[ée]e)`,
    String.raw`\bsynergies?\b`,
    String.raw`\bin fine\b`,
    String.raw`en fin de compte`,
    String.raw`(?:paysage|[ée]cosyst[èe]me) (?:num[ée]rique|actuel|technologique|[ée]conomique)`,
    String.raw`au c(?:œ|oe)ur (?:de|des|du)`,
    String.raw`(?:nous|on) (?:explorerons|examinerons|verrons|analyserons|aborderons)`,
    String.raw`permet(?:tant|tent)? (?:ainsi )?de (?:mieux )?(?:comprendre|appr[ée]hender|optimiser|renforcer|garantir)`,
    String.raw`(?:favoris|renforc|optimis)(?:er|ant) (?:ainsi )?(?:la|le|les|l['’]) ?(?:efficacit[ée]|performance|collaboration|innovation|durabilit[ée])`,
    String.raw`de mani[èe]re (?:significative|optimale|efficace|durable|proactive)`,
    String.raw`cela (?:permet|souligne|t[ée]moigne|d[ée]montre|illustre)`,
    String.raw`(?:t[ée]moigne|t[ée]moignent) de`,
    String.raw`(?:force|il) est de constater`,
    String.raw`\bcrucia(?:l|le|les|ux)\b`,
  ],
  en: [
    String.raw`it(?:'s| is) (?:important|crucial|essential|worth) (?:to note|noting|to remember|to consider|mentioning)`,
    String.raw`plays? an? (?:crucial|pivotal|vital|key|significant|central|essential) role`,
    String.raw`in today['’]s (?:fast-paced|digital|ever-changing|rapidly evolving|modern|interconnected)`,
    String.raw`ever-(?:evolving|changing|growing)`,
    String.raw`rapidly evolving`,
    String.raw`\bdelv(?:e|es|ing)\b`,
    String.raw`\btapestry\b`,
    String.raw`testament to`,
    String.raw`navigat(?:e|ing) the (?:complexities|challenges|landscape)`,
    String.raw`\bin conclusion\b\s*,`,
    String.raw`\bin summary\b\s*,`,
    String.raw`\boverall\b\s*,`,
    String.raw`\bultimately\b\s*,`,
    String.raw`not only\b.{0,120}\bbut also`,
    String.raw`an? (?:wide|broad|diverse|rich) (?:range|array|variety|spectrum) of`,
    String.raw`\b(?:foster(?:ing|s)?|leverag(?:e|es|ing)|harness(?:es|ing)?|streamlin(?:e|es|ing)|underscor(?:e|es|ing)|showcas(?:e|es|ing))\b`,
    String.raw`\b(?:seamless(?:ly)?|robust|comprehensive|nuanced|multifaceted|pivotal|paramount|intricate|holistic)\b`,
    String.raw`\b(?:landscape|realm|paradigm|synergy)\b`,
    String.raw`\bembark(?:s|ing)? on\b`,
    String.raw`\bserves? as an?\b`,
    String.raw`\b(?:additionally|furthermore|moreover)\b\s*,`,
    String.raw`shed(?:s|ding)? light on`,
    String.raw`a (?:deeper|better) understanding`,
  ],
};

const TICS = {
  fr: TICS_SRC.fr.map((s) => pyRe(s)),
  en: TICS_SRC.en.map((s) => pyRe(s)),
};

const CONNECTEURS = {
  fr: pyRe(String.raw`^(?:de plus|en outre|par ailleurs|ainsi|enfin|en effet|cependant|n[ée]anmoins|toutefois|d['’]une part|d['’]autre part|en conclusion|en somme|finalement|premi[èe]rement|deuxi[èe]mement|en r[ée]sum[ée]|par cons[ée]quent|de surcro[îi]t|dans ce contexte|dans cette optique|[àa] cet [ée]gard|pour ce faire)\b`),
  en: pyRe(String.raw`^(?:additionally|furthermore|moreover|however|overall|in conclusion|in summary|ultimately|firstly|secondly|consequently|therefore|thus|in addition|notably|importantly|as a result|in this context)\b`),
};

const MARQUES = {
  fr: pyRe(String.raw`\b(?:j['’]ai|je pense|je crois|[àa] mon avis|perso|franchement|bref|du coup|genre|en gros|voil[àa]|bon,|ben|bah|hein|quoi\s*[.!?]|j['’]avoue|on s['’]est|on a (?:fait|vu|eu))\b`),
  en: pyRe(String.raw`\b(?:i think|i guess|i['’]m|i['’]ve|honestly|basically|kinda|gonna|wanna|anyway|yeah|lol|tbh)\b`),
};

const MARQUES_TYPO = pyRe(String.raw`[!?]{2,}|\.\.\.|\s[,.](?!\d)|  +|:\)|;\)|\b\w*(\w)\1{3,}\w*\b`);
const TRIADES = pyRe(String.raw`\b\w+(?: \w+){0,3}, \w+(?: \w+){0,3},? (?:et|and|ou|or) \w+`);

function borne(x, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, x));
}

function cvOf(vals) {
  if (!vals || vals.length < 2) return null;
  const m = mean(vals);
  return m ? pstdev(vals) / m : null;
}

function estMinuscule(ch) {
  if (!ch) return false;
  return ch === ch.toLowerCase() && ch !== ch.toUpperCase();
}

export function decouperPassages(doc, zoneExclue = null) {
  const passages = [];
  let courant = [];
  const ex0 = zoneExclue ? zoneExclue[0] : doc.tokens.length + 1;
  const ex1 = zoneExclue ? zoneExclue[1] : doc.tokens.length + 1;
  const pousser = () => {
    if (courant.length) passages.push([courant[0][0], courant[courant.length - 1][1]]);
  };
  for (const [p0, p1] of doc.paragraphes) {
    if (p0 >= ex0 && p1 <= ex1) continue;
    if (estTitre(doc, p0, p1)) {
      pousser();
      courant = [];
      continue;
    }
    for (const ph of phrasesDans(doc, p0, p1)) {
      courant.push(ph);
      const taille = courant[courant.length - 1][1] - courant[0][0];
      if (taille >= MOTS_PASSAGE_MAX) {
        pousser();
        courant = [];
      }
    }
    if (courant.length && courant[courant.length - 1][1] - courant[0][0] >= MOTS_PASSAGE_MIN) {
      pousser();
      courant = [];
    }
  }
  pousser();
  if (passages.length >= 2) {
    const dernier = passages[passages.length - 1];
    if (dernier[1] - dernier[0] < MOTS_PASSAGE_MIN / 2) {
      passages.pop();
      passages[passages.length - 1][1] = dernier[1];
    }
  }
  return passages;
}

function longueursPhrases(doc, t0, t1) {
  return phrasesDans(doc, t0, t1).filter(([a, b]) => b - a >= 3).map(([a, b]) => b - a);
}

export function scorePassage(doc, t0, t1, langue, cvDoc, cvPar) {
  const texte = doc.texte.slice(doc.tokens[t0][0], doc.tokens[t1 - 1][1] + 1);
  const mots = t1 - t0;
  const lg = longueursPhrases(doc, t0, t1);
  let cv = cvOf(lg);
  if (cv == null || lg.length < 4) cv = cv == null ? cvDoc : (cv + (cvDoc || cv)) / 2;
  const lang = TICS[langue] ? langue : null;
  const sRegularite = borne((0.55 - (cv || 0.55)) / 0.3) * Math.min(1, lg.length / 5);
  const tics = [];
  if (lang) for (const rx of TICS[lang]) tics.push(...toutes(rx, texte));
  const sTics = borne((tics.length * 100) / Math.max(mots, 1) / 1.6);
  const debuts = phrasesDans(doc, t0, t1).map(([a, b]) => {
    const finTok = Math.min(b, a + 6) - 1;
    return doc.texte.slice(doc.tokens[a][0], doc.tokens[finTok][1]);
  });
  let sConnect = 0;
  if (lang && debuts.length) {
    const ratio = debuts.filter((d) => CONNECTEURS[lang].test(d)).length / debuts.length;
    sConnect = borne((ratio - 0.1) / 0.3);
  }
  const triades = toutes(TRIADES, texte).length;
  const sTriades = borne(triades / Math.max(debuts.length, 1) / 0.5);
  const moyenne = lg.length ? mean(lg) : 0;
  const sLongueur = moyenne >= 16 && moyenne <= 32 ? 1 : 0.3;
  const sParagraphes = cvPar != null ? borne((0.5 - cvPar) / 0.3) : 0;
  let humains = lang ? toutes(MARQUES[lang], texte).length : 0;
  humains += toutes(MARQUES_TYPO, texte).length;
  humains += debuts.filter((d) => estMinuscule(d[0])).length;
  const sHumain = borne((humains * 100) / Math.max(mots, 1) / 2);
  let score = 0.3 * sRegularite + 0.25 * sTics + 0.15 * sConnect + 0.1 * sTriades
    + 0.1 * sLongueur + 0.1 * sParagraphes - 0.3 * sHumain;
  if (lang == null) score *= 0.6;
  score = round(borne(score), 2);
  return [score, {
    variation_longueur_phrases: cv == null ? null : round(cv, 2),
    longueur_moyenne_phrases: round(moyenne, 1),
    tics_de_langage: tics.slice(0, 12),
    part_debuts_par_connecteur: round(sConnect, 2),
    enumerations_par_trois: triades,
    indices_humains: humains,
  }];
}

export function niveau(score) {
  if (score >= SEUIL_IA) return "ia";
  if (score >= SEUIL_GRIS) return "zone grise";
  return "humain";
}

export function analyserIa(doc, langue, zoneExclue = null, avis = {}) {
  const nb = doc.tokens.length - (zoneExclue ? zoneExclue[1] - zoneExclue[0] : 0);
  if (nb < MIN_MOTS_DOCUMENT) return null;
  const lgDoc = doc.phrases.filter(([a, b]) => b - a >= 3).map(([a, b]) => b - a);
  const cvDoc = cvOf(lgDoc);
  const tailles = doc.paragraphes.filter(([a, b]) => b - a >= 20).map(([a, b]) => b - a);
  const cvPar = tailles.length >= 3 ? cvOf(tailles) : null;
  const passages = [];
  let k = 0;
  for (const [t0, t1] of decouperPassages(doc, zoneExclue)) {
    k += 1;
    const pid = `P${k}`;
    const [score, details] = scorePassage(doc, t0, t1, langue, cvDoc, cvPar);
    const heur = niveau(score);
    const a = avis[pid] || {};
    const verdictClaude = String(a.verdict || "").toLowerCase().trim();
    let final;
    let origine;
    if (verdictClaude === "ia" || verdictClaude === "humain") {
      final = verdictClaude;
      origine = "avis de Claude";
    } else {
      final = heur === "ia" ? "ia" : "humain";
      origine = "heuristique";
    }
    passages.push({
      id: pid,
      debut: t0,
      fin: t1,
      mots: t1 - t0,
      scoreHeuristique: score,
      niveauHeuristique: heur,
      avis: verdictClaude || null,
      raison: a.raison || null,
      verdict: final,
      origineVerdict: origine,
      indices: details,
      texte: extrait(doc, t0, t1),
    });
  }
  return passages;
}
