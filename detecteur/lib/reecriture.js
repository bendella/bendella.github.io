/**
 * Suggestions de réécriture pour clarifier le style.
 * Règles locales, appliquées une par une. Ce n'est pas un outil pour
 * rendre un texte indétectable : les explications parlent de clarté.
 */
import { documentDepuisTexte, detecterLangue, normaliserMot } from "./texte.js?v=20261205r11";
import { mean, pstdev } from "./util.js?v=20261205r11";

const VERBES = new Map([
  ["redige", ["rédige", "rédigent"]],
  ["realise", ["réalise", "réalisent"]],
  ["effectue", ["effectue", "effectuent"]],
  ["analyse", ["analyse", "analysent"]],
  ["propose", ["propose", "proposent"]],
  ["decide", ["décide", "décident"]],
  ["utilise", ["utilise", "utilisent"]],
  ["organise", ["organise", "organisent"]],
  ["publie", ["publie", "publient"]],
  ["observe", ["observe", "observent"]],
  ["mesure", ["mesure", "mesurent"]],
  ["definit", ["définit", "définissent"]],
  ["prevu", ["prévoit", "prévoient"]],
  ["prevoir", ["prévoit", "prévoient"]],
  ["fait", ["fait", "font"]],
  ["mise", ["met", "mettent"]],
  ["mis", ["met", "mettent"]],
  ["mene", ["mène", "mènent"]],
  ["ecrit", ["écrit", "écrivent"]],
  ["ecrite", ["écrit", "écrivent"]],
  ["presente", ["présente", "présentent"]],
  ["decrit", ["décrit", "décrivent"]],
  ["valide", ["valide", "valident"]],
  ["controle", ["contrôle", "contrôlent"]],
]);

function cap(s) {
  const m = /^(\s*)(\p{L})([\s\S]*)$/u.exec(s);
  if (!m) return s;
  return m[1] + m[2].toLocaleUpperCase("fr") + m[3];
}

function lcFirst(s) {
  const m = /^(\s*)(\p{L})([\s\S]*)$/u.exec(s);
  if (!m) return s;
  return m[1] + m[2].toLocaleLowerCase("fr") + m[3];
}

function mots(s) {
  return (s.match(/\p{L}+/gu) || []).length;
}

/**
 * Efface une formule d'annonce et reprend la phrase sur le mot suivant.
 * Le motif doit s'arrêter juste avant ce mot (espace inclus).
 */
function effaceAnnonce(match, texte, index) {
  const reste = texte.slice(index + match.length);
  const m = /^(\p{L}[\p{L}'’-]*)/u.exec(reste);
  if (!m) return null;
  return {
    debut: index,
    fin: index + match.length + m[0].length,
    proposition: cap(m[1]),
  };
}

function simple(proposition) {
  return (match, texte, index) => ({
    debut: index,
    fin: index + match.length,
    proposition,
  });
}

function selonForme(formes) {
  return (match, texte, index) => {
    const bas = match.toLowerCase();
    let proposition = formes.autre;
    if (/^jouent\b|^ouvrent\b|^s'inscrivent\b|^t[ée]moignent\b/.test(bas)) proposition = formes.pluriel || formes.autre;
    else if (/^jouant\b|^ouvrant\b|^permettant\b/.test(bas)) proposition = formes.participe || formes.autre;
    else proposition = formes.singulier || formes.autre;
    return { debut: index, fin: index + match.length, proposition };
  };
}

const REGLES = [
  {
    categorie: "tic",
    priorite: 1,
    titre: "Formule d'annonce",
    explication: "La phrase peut commencer par l'idée. « Il est important de souligner que » n'ajoute rien.",
    re: /il (?:est|semble) (?:important|essentiel|crucial|primordial|fondamental|n[ée]cessaire) de (?:noter|souligner|rappeler|comprendre|mentionner|pr[ée]ciser) que\s+/giu,
    appliquer: effaceAnnonce,
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Formule d'annonce",
    explication: "« Il convient de noter que » retarde la phrase. On peut l'enlever.",
    re: /il convient de (?:noter|souligner|rappeler|mentionner|pr[ée]ciser) que\s+/giu,
    appliquer: effaceAnnonce,
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Formule d'annonce",
    explication: "« Il est à noter que » se retire sans changer le sens.",
    re: /il est [àa] noter que\s+/giu,
    appliquer: effaceAnnonce,
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Formule d'annonce",
    explication: "« Force est de constater que » est une tournure creuse.",
    re: /force est de constater que\s+/giu,
    appliquer: effaceAnnonce,
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Formule d'annonce",
    explication: "« Il va sans dire que » annonce une évidence. Autant dire la chose.",
    re: /il va sans dire que\s+/giu,
    appliquer: effaceAnnonce,
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Rôle « crucial »",
    explication: "« Jouer un rôle crucial » est une formule passe-partout. Un verbe concret dit mieux l'action.",
    re: /jou(?:e|ent|ant) un r[ôo]le (?:crucial|essentiel|cl[ée]|majeur|central|primordial|d[ée]terminant|fondamental|pr[ée]pond[ée]rant)/giu,
    appliquer: selonForme({ singulier: "compte", pluriel: "comptent", participe: "qui compte" }),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Monde « en évolution »",
    explication: "L'entrée en matière « dans un monde en constante évolution » peut céder la place à un repère plus simple.",
    re: /dans un monde en (?:constante|perp[ée]tuelle) [ée]volution,?/giu,
    appliquer: simple("aujourd'hui"),
  },
  {
    categorie: "cliche",
    priorite: 2,
    titre: "Cliché",
    explication: "« En constante évolution » ne précise pas ce qui change.",
    re: /en (?:constante|perp[ée]tuelle) [ée]volution/giu,
    appliquer: simple("qui change"),
  },
  {
    categorie: "cliche",
    priorite: 2,
    titre: "Cliché",
    explication: "« À l'ère du numérique » date vite. « Aujourd'hui » suffit, ou un fait daté.",
    re: /[àa] l['’][èe]re (?:du num[ée]rique|num[ée]rique|de l['’]intelligence artificielle|moderne)/giu,
    appliquer: simple("aujourd'hui"),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Éventail et myriade",
    explication: "« Un large éventail », « une myriade » gonflent une énumération sans la préciser.",
    re: /un (?:large|vaste) (?:[ée]ventail|panel) d['’]es?|une (?:myriade|pl[ée]thore|panoplie) d['’]es?/giu,
    appliquer: simple("beaucoup de"),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "S'inscrire dans une démarche",
    explication: "La formule est abstraite. « Relève de » garde le lien, avec moins de mousse.",
    re: /s['’]inscri(?:t|vent) dans (?:une|la|le)/giu,
    appliquer: (match) => {
      const verbe = /vent/i.test(match) ? "relèvent" : "relève";
      const fin = match.trim();
      const suite = /une$/i.test(fin) ? "d'une" : /la$/i.test(fin) ? "de la" : "du";
      return { debut: 0, fin: 0, proposition: `${verbe} ${suite}`, _relatif: true };
    },
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Levier, pilier, catalyseur",
    explication: "L'image (« véritable levier », « réel pilier ») remplace souvent un fait. On peut la raccourcir.",
    re: /(?:v[ée]ritable|r[ée]el) levier/giu,
    appliquer: simple("moyen utile"),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Levier, pilier, catalyseur",
    explication: "« Véritable atout » insiste sans préciser en quoi.",
    re: /(?:v[ée]ritable|r[ée]el) atout/giu,
    appliquer: simple("atout"),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Levier, pilier, catalyseur",
    explication: "« Véritable pilier » est une image usée.",
    re: /(?:v[ée]ritable|r[ée]el) (?:pilier|moteur|catalyseur)/giu,
    appliquer: simple("point d'appui"),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Ouvrir la voie",
    explication: "« Ouvrir la voie à » se remplace par « permettre », plus direct.",
    re: /ouvr(?:e|ent|ant) la voie [àa]/giu,
    appliquer: selonForme({ singulier: "permet", pluriel: "permettent", participe: "permettant" }),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Approche holistique",
    explication: "« Approche holistique » ou « vision globale et intégrée » ne dit pas ce qu'on regarde ensemble.",
    re: /(?:approche|vision) (?:holistique|globale et int[ée]gr[ée]e)/giu,
    appliquer: simple("vue d'ensemble"),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Enjeux majeurs",
    explication: "« Enjeux majeurs » ou « défis cruciaux » restent vagues. « Questions importantes » est plus sobre ; un exemple concret vaut mieux.",
    re: /(?:enjeux?|d[ée]fis?) (?:majeurs?|cruciaux|consid[ée]rables)/giu,
    appliquer: simple("questions importantes"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Adverbe de remplissage",
    explication: "« De manière significative » alourdit. Un adverbe court, ou un chiffre, est plus net.",
    re: /de mani[èe]re significative/giu,
    appliquer: simple("nettement"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Adverbe de remplissage",
    explication: "« De manière optimale » ne dit pas selon quel critère.",
    re: /de mani[èe]re optimale/giu,
    appliquer: simple("au mieux"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Adverbe de remplissage",
    explication: "« De manière efficace » peut souvent disparaître au profit du verbe.",
    re: /de mani[èe]re efficace/giu,
    appliquer: simple("bien"),
  },
  {
    categorie: "cliche",
    priorite: 2,
    titre: "Cliché",
    explication: "« Au cœur de » est une image très employée. « Dans » suffit souvent.",
    re: /au c(?:œ|oe)ur (?:de|des|du)/giu,
    appliquer: (match) => {
      const fin = match.trim().toLowerCase();
      const proposition = fin.endsWith("des") ? "dans les" : fin.endsWith("du") ? "dans le" : "dans";
      return { debut: 0, fin: 0, proposition, _relatif: true };
    },
  },
  {
    categorie: "cliche",
    priorite: 2,
    titre: "Cliché",
    explication: "« À l'heure actuelle » et « de nos jours » veulent dire « aujourd'hui ».",
    re: /[àa] l['’]heure actuelle|de nos jours/giu,
    appliquer: simple("aujourd'hui"),
  },
  {
    categorie: "cliche",
    priorite: 2,
    titre: "Cliché",
    explication: "« Plus que jamais » intensifie sans mesure.",
    re: /plus que jamais/giu,
    appliquer: simple("encore"),
  },
  {
    categorie: "cliche",
    priorite: 2,
    titre: "Cliché",
    explication: "« Mettre en lumière » ou « mettre en exergue » : « montrer » est plus simple.",
    re: /mettre en (?:lumi[èe]re|exergue)/giu,
    appliquer: simple("montrer"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Tournure administrative",
    explication: "« Dans le cadre de » se resserre souvent en « pour » ou « pendant », selon le contexte. Ici : « pour ».",
    re: /dans le cadre de/giu,
    appliquer: simple("pour"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Tournure administrative",
    explication: "« Au niveau de » est un fourre-tout. « Pour » est plus net dans la plupart des phrases.",
    re: /au niveau de/giu,
    appliquer: simple("pour"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Tournure administrative",
    explication: "« En termes de » se remplace par « pour » ou « côté ».",
    re: /en termes de/giu,
    appliquer: simple("pour"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Tournure administrative",
    explication: "« Dans le but de » veut dire « pour ».",
    re: /dans le but de/giu,
    appliquer: simple("pour"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Tournure administrative",
    explication: "« Il est nécessaire de » se dit « il faut ».",
    re: /il est (?:n[ée]cessaire|primordial|indispensable) de/giu,
    appliquer: simple("il faut"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Tournure administrative",
    explication: "« Il a été décidé de » cache qui décide. « On a décidé de » remet un sujet.",
    re: /il a [ée]t[ée] (?:d[ée]cid[ée]|convenu) de/giu,
    appliquer: (match) => ({
      debut: 0,
      fin: 0,
      proposition: /convenu/i.test(match) ? "on a convenu de" : "on a décidé de",
      _relatif: true,
    }),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Formule de courrier",
    explication: "« Nous vous prions de bien vouloir » s'allège en « merci de ».",
    re: /nous vous prions de bien vouloir/giu,
    appliquer: simple("merci de"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Nom à la place du verbe",
    explication: "« Procéder à l'analyse » redevient « analyser ».",
    re: /proc[ée]der [àa] l['’]analyse/giu,
    appliquer: simple("analyser"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Nom à la place du verbe",
    explication: "« Procéder à la vérification » redevient « vérifier ».",
    re: /proc[ée]der [àa] la v[ée]rification/giu,
    appliquer: simple("vérifier"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Nom à la place du verbe",
    explication: "« Procéder à l'examen » redevient « examiner ».",
    re: /proc[ée]der [àa] l['’]examen/giu,
    appliquer: simple("examiner"),
  },
  {
    categorie: "lourdeur",
    priorite: 2,
    titre: "Nom à la place du verbe",
    explication: "« Procéder à la mise en place » redevient « mettre en place ».",
    re: /proc[ée]der [àa] la mise en place/giu,
    appliquer: simple("mettre en place"),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Tournure d'assistant (anglais)",
    explication: "« It's important to note that » se retire : la phrase commence par le fait.",
    re: /it(?:'s| is) (?:important|crucial|essential|worth) (?:to note|noting) that\s+/giu,
    appliquer: effaceAnnonce,
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Tournure d'assistant (anglais)",
    explication: "« Plays a crucial role » est une formule toute faite. « Matters » est plus direct.",
    re: /plays? an? (?:crucial|pivotal|vital|key|significant|central|essential) role/giu,
    appliquer: (match) => ({ debut: 0, fin: 0, proposition: /^plays\b/i.test(match) ? "matters" : "matter", _relatif: true }),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Tournure d'assistant (anglais)",
    explication: "« In today's fast-paced world » est une entrée en matière vide.",
    re: /in today['’]s (?:fast-paced|digital|ever-changing|rapidly evolving|modern|interconnected)(?: world)?/giu,
    appliquer: simple("today"),
  },
  {
    categorie: "tic",
    priorite: 1,
    titre: "Tournure d'assistant (anglais)",
    explication: "« Leverage » et « foster », très fréquents dans les textes d'assistant, se disent plus simplement.",
    re: /\b(?:leverag(?:e|es|ing)|foster(?:s|ing)?)\b/giu,
    appliquer: (match) => {
      const bas = match.toLowerCase();
      let proposition = "use";
      if (bas.startsWith("foster")) proposition = bas.endsWith("ing") ? "encouraging" : bas.endsWith("s") ? "encourages" : "encourage";
      else if (bas.endsWith("ing")) proposition = "using";
      else if (bas.endsWith("es")) proposition = "uses";
      return { debut: 0, fin: 0, proposition, _relatif: true };
    },
  },
];

const RE_CONNECTEUR = /^(de plus|en outre|par ailleurs|ainsi|enfin|en effet|cependant|n[ée]anmoins|toutefois|d['’]une part|d['’]autre part|en conclusion|en somme|finalement|premi[èe]rement|deuxi[èe]mement|en r[ée]sum[ée]|par cons[ée]quent|de surcro[îi]t|dans ce contexte|dans cette optique|[àa] cet [ée]gard|pour ce faire|additionally|furthermore|moreover|however|in conclusion|in summary|ultimately|firstly|secondly|consequently|therefore|thus|in addition)\s*,\s+(\p{L})/iu;

const RE_PASSIF = /([^.!?\n]{3,80}?)\s+(est|sont|a été|ont été)\s+(\p{L}+)\s+par\s+([^,.;!?\n]{2,60})/giu;

function suggestionsPassif(texte) {
  const out = [];
  for (const m of texte.matchAll(RE_PASSIF)) {
    const sujet = m[1].trim();
    const aux = m[2].toLowerCase();
    const part = m[3];
    const agent = m[4].trim();
    if (mots(sujet) > 10 || mots(agent) > 10 || mots(sujet) < 1) continue;
    const cle = normaliserMot(part);
    const couple = VERBES.get(cle);
    if (!couple) continue;
    const pluriel = aux === "sont" || aux === "ont été";
    const verbe = couple[pluriel ? 1 : 0];
    const proposition = `${cap(agent)} ${verbe} ${lcFirst(sujet)}`;
    out.push({
      categorie: "lourdeur",
      priorite: 2,
      titre: "Passif administratif",
      explication: "Le complément d'agent peut devenir le sujet. La phrase dit alors qui fait l'action.",
      debut: m.index,
      fin: m.index + m[0].length,
      original: m[0],
      proposition,
    });
  }
  return out;
}

function suggestionsRegles(texte) {
  const out = [];
  for (const regle of REGLES) {
    const re = new RegExp(regle.re.source, regle.re.flags);
    for (const m of texte.matchAll(re)) {
      const brut = regle.appliquer(m[0], texte, m.index);
      if (!brut) continue;
      const debut = brut._relatif ? m.index : brut.debut;
      const fin = brut._relatif ? m.index + m[0].length : brut.fin;
      if (fin <= debut) continue;
      const original = texte.slice(debut, fin);
      if (brut.proposition === original) continue;
      out.push({
        categorie: regle.categorie,
        priorite: regle.priorite,
        titre: regle.titre,
        explication: regle.explication,
        debut,
        fin,
        original,
        proposition: brut.proposition,
      });
    }
  }
  return out;
}

function spanPhrase(doc, a, b) {
  const debut = doc.tokens[a][0];
  const finMot = doc.tokens[b - 1][1];
  const suivant = b < doc.tokens.length ? doc.tokens[b][0] : doc.texte.length;
  return { debut, fin: Math.max(finMot, suivant) };
}

function suggestionsConnecteurs(doc) {
  const phrases = doc.phrases.filter(([a, b]) => b - a >= 4);
  if (phrases.length < 3) return [];
  const trouves = [];
  phrases.forEach(([a, b], index) => {
    const { debut } = spanPhrase(doc, a, b);
    const tranche = doc.texte.slice(debut, debut + 80);
    const m = RE_CONNECTEUR.exec(tranche);
    if (m) trouves.push({ index, debut, match: m[0], lettre: m[2], connecteur: m[1] });
  });
  const groupe = trouves.filter((t) => trouves.some((u) => u !== t && Math.abs(u.index - t.index) <= 4));
  const ratio = trouves.length / phrases.length >= 0.25 && trouves.length >= 2;
  const retenus = ratio ? trouves : groupe;
  if (retenus.length < 2) return [];
  return retenus.map((t) => {
    const fin = t.debut + t.match.length;
    return {
      categorie: "connecteur",
      priorite: 3,
      titre: "Connecteur mécanique",
      explication: `« ${cap(t.connecteur)} » ouvre déjà plusieurs phrases. On peut l'enlever ici : la phrase tient sans lui. Variez plutôt le rythme que d'enchaîner les mêmes charnières.`,
      debut: t.debut,
      fin,
      original: doc.texte.slice(t.debut, fin),
      proposition: t.lettre.toLocaleUpperCase("fr"),
    };
  });
}

function cvPhrases(doc) {
  const lg = doc.phrases.map(([a, b]) => b - a).filter((n) => n >= 3);
  if (lg.length < 4) return null;
  const m = mean(lg);
  const cv = m ? pstdev(lg) / m : null;
  return {
    variation: cv,
    min: Math.min(...lg),
    max: Math.max(...lg),
    moyenne: m,
    nombre: lg.length,
    uniforme: cv != null && cv < 0.28,
  };
}

function suggestionsRythme(doc, texte) {
  const info = cvPhrases(doc);
  if (!info?.uniforme) return { rythme: info, suggestions: [] };
  let meilleur = null;
  for (const [a, b] of doc.phrases) {
    const n = b - a;
    if (n < 18) continue;
    const { debut, fin } = spanPhrase(doc, a, b);
    const span = texte.slice(debut, fin);
    const virgules = span.match(/,/g);
    if (!virgules || virgules.length !== 1) continue;
    const rel = span.indexOf(",");
    const apres = span.slice(rel);
    const m = /^,\s+(\p{L})/u.exec(apres);
    if (!m) continue;
    const gauche = span.slice(0, rel);
    const droite = span.slice(rel + m[0].length - 1);
    if (mots(gauche) < 6 || mots(droite) < 6) continue;
    if (/\bet\b/i.test(span.slice(rel, rel + 40))) continue;
    const absolu = debut + rel;
    const item = {
      categorie: "rythme",
      priorite: 4,
      titre: "Phrases de longueur trop proche",
      explication: `Les phrases font à peu près la même taille (environ ${Math.round(info.moyenne)} mots, de ${info.min} à ${info.max}). Couper celle-ci en deux casse un peu cette régularité et laisse respirer le passage.`,
      debut: absolu,
      fin: absolu + m[0].length,
      original: texte.slice(absolu, absolu + m[0].length),
      proposition: `. ${m[1].toLocaleUpperCase("fr")}`,
      poids: n,
    };
    if (!meilleur || item.poids > meilleur.poids) meilleur = item;
  }
  return { rythme: info, suggestions: meilleur ? [meilleur] : [] };
}

function sansChevauchement(liste) {
  const tries = [...liste].sort((a, b) => a.priorite - b.priorite || a.debut - b.debut);
  const gardes = [];
  for (const s of tries) {
    if (gardes.some((g) => s.debut < g.fin && g.debut < s.fin)) continue;
    gardes.push(s);
  }
  gardes.sort((a, b) => a.debut - b.debut);
  return gardes.map((s, i) => ({
    id: `${s.categorie}-${s.debut}-${i}`,
    categorie: s.categorie,
    titre: s.titre,
    explication: s.explication,
    debut: s.debut,
    fin: s.fin,
    original: s.original,
    proposition: s.proposition,
  }));
}

export function suggerer(brut) {
  const texte = String(brut || "").replace(/\r\n/g, "\n");
  const doc = documentDepuisTexte("brouillon", texte);
  const langue = detecterLangue(doc);
  const rythmeBloc = suggestionsRythme(doc, doc.texte);
  const suggestions = sansChevauchement([
    ...suggestionsRegles(doc.texte),
    ...suggestionsPassif(doc.texte),
    ...suggestionsConnecteurs(doc),
    ...rythmeBloc.suggestions,
  ]);
  return {
    langue,
    rythme: rythmeBloc.rythme,
    suggestions,
  };
}

export function appliquerSuggestion(texte, s) {
  return texte.slice(0, s.debut) + s.proposition + texte.slice(s.fin);
}

export const CATEGORIES = {
  tic: "Tics de style",
  cliche: "Clichés",
  connecteur: "Connecteurs répétitifs",
  rythme: "Rythme des phrases",
  lourdeur: "Tournures lourdes",
};
