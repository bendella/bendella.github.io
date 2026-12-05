/**
 * Orchestration : scores, sources, passages IA, altérations, pistes web.
 * Port de `scripts/analyser.py`. Les seuils de similitudes (10 % / 25 %) sont
 * ceux publiés par Compilatio. Ceux de l'IA (20 % / 40 %) viennent de sources
 * tierces et ne sont pas confirmés par Compilatio.
 */
import { analyserAlterations, phrasesAlterees } from "./alteration.js?v=20261205r10";
import { analyserIa, SEUIL_GRIS } from "./ia.js?v=20261205r10";
import { analyserSimilitudes, trouverPhrase } from "./similitudes.js?v=20261205r10";
import {
  construire,
  detecterLangue,
  documentDepuisTexte,
  estTitre,
  extrait,
  HOMOGLYPHES,
  INVISIBLES,
  motsContenu,
  normaliserMot,
  zoneBibliographie,
  zonesCitations,
} from "./texte.js?v=20261205r10";
import { dateFr, round } from "./util.js?v=20261205r10";

/** En dessous, le pourcentage d'IA n'est pas affiché : trop peu de passages. */
export const MIN_PASSAGES_TAUX = 3;

export function couleurSeuil(valeur, seuils) {
  if (valeur == null || Number.isNaN(valeur)) return "gris";
  const [bas, haut] = seuils;
  if (valeur < bas) return "vert";
  if (valeur < haut) return "orange";
  return "rouge";
}

export function chargerTexte(nom, brut, masques = [], meta = {}) {
  const doc = documentDepuisTexte(nom, brut, masques, meta);
  const type = doc.meta.type || (doc.meta.url ? "web" : "local");
  return {
    nom: doc.nom,
    type,
    doc,
    url: doc.meta.url || "",
    titre: doc.meta.titre || "",
  };
}

export function requetesWeb(doc, etiq, exclues, citeMots, k) {
  const candidates = [];
  for (const [a, b] of doc.phrases) {
    if (b - a < 12 || estTitre(doc, a, b)) continue;
    let exclu = false;
    for (let i = a; i < b; i++) if (exclues[i]) exclu = true;
    if (exclu) continue;
    let sim = 0;
    for (let i = a; i < b; i++) if (etiq[i]) sim += 1;
    if (sim > 0.8 * (b - a)) continue;
    const L = Math.min(14, b - a);
    let meilleur = -1;
    let deb = a;
    for (let s = a; s <= b - L; s++) {
      let dans = false;
      let hors = false;
      for (let i = s; i < s + L; i++) {
        if (citeMots.has(i)) dans = true;
        else hors = true;
      }
      if (dans && hors) continue;
      const contenu = motsContenu(doc, s, s + L);
      let score = contenu.length;
      for (const m of contenu) {
        if (m.length >= 8) score += 1;
        if (/\d/.test(m)) score += 2;
      }
      if (score > meilleur) {
        meilleur = score;
        deb = s;
      }
    }
    if (meilleur >= 0) candidates.push([a, deb, deb + L, meilleur]);
  }
  if (!candidates.length) return [];
  const kk = Math.max(1, Math.min(k, candidates.length));
  const n = doc.tokens.length;
  const choisies = [];
  for (let seg = 0; seg < kk; seg++) {
    const lo = (seg * n) / kk;
    const hi = ((seg + 1) * n) / kk;
    const dans = candidates.filter((c) => lo <= c[0] && c[0] < hi && !choisies.includes(c));
    if (dans.length) choisies.push(dans.reduce((m, c) => (c[3] > m[3] ? c : m)));
  }
  return choisies.map(([, d0, d1], idx) => {
    const brut = doc.texte.slice(doc.tokens[d0][0], doc.tokens[d1 - 1][1]);
    let propre = "";
    for (const c of brut) {
      if (INVISIBLES.has(c)) continue;
      propre += HOMOGLYPHES[c] || c;
    }
    propre = propre.replace(/\s+/g, " ").trim();
    return { id: `R${idx + 1}`, phrase: propre, requete: `"${propre}"`, mots: d1 - d0 };
  });
}

export function lienGoogle(phrase) {
  return `https://www.google.com/search?q=${encodeURIComponent(`"${phrase}"`)}`;
}

export function analyserDocument(doc, sources, options = {}) {
  const nGram = options.n ?? 5;
  const minMots = options.minMots ?? 8;
  const avis = options.avis || {};
  const seuils = {
    sim: options.seuilsSim || [10, 25],
    ia: options.seuilsIa || [20, 40],
  };
  const langue = detecterLangue(doc);
  const bib = options.garderBiblio ? null : zoneBibliographie(doc);
  const n = doc.tokens.length;
  const exclues = Array.from({ length: n }, (_, i) => !!(bib && bib[0] <= i && i < bib[1]));
  const toutes = sources.map((s) => ({ ...s, motsCommuns: 0 }));

  const corrWeb = [];
  for (const h of options.webHits || []) {
    if (h.document && h.document !== doc.nom) continue;
    const brut = h.phrase || "";
    const phrase = [];
    for (const m of brut.matchAll(/[\p{L}\p{N}]+/gu)) {
      const p = normaliserMot(m[0]);
      if (p) phrase.push(p);
    }
    const pos = trouverPhrase(doc, phrase);
    if (!pos) continue;
    const url = h.url || "";
    let s = toutes.find((t) => t.url && t.url === url);
    if (!s) {
      const d = construire(url || "web", h.extrait || h.phrase || "");
      s = { id: "", nom: url || "web", type: "web", doc: d, url, titre: h.titre || "", motsCommuns: 0 };
      toutes.push(s);
    }
    corrWeb.push({
      source: "",
      type: "web-phrase",
      d0: pos[0],
      d1: pos[1],
      s0: 0,
      s1: 0,
      score: 1,
      _url: url,
    });
  }
  toutes.forEach((s, i) => {
    s.id = `S${i + 1}`;
  });
  for (const c of corrWeb) {
    const s = toutes.find((t) => t.url && t.url === c._url) || toutes.find((t) => t.nom === (c._url || "web"));
    c.source = s.id;
  }

  const { correspondances, etiquette, candidates } = analyserSimilitudes(doc, toutes, {
    n: nGram,
    minMots,
    correspondancesWeb: corrWeb,
    avis: avis.similitudes || {},
  });
  for (let i = 0; i < n; i++) if (exclues[i]) etiquette[i] = null;
  const gardees = correspondances.filter((c) => {
    for (let i = c.d0; i < c.d1; i++) if (etiquette[i] === c) return true;
    return false;
  });

  const cites = zonesCitations(doc);
  const citeMots = new Set();
  for (const [a, b] of cites) for (let i = a; i < b; i++) citeMots.add(i);

  const { constats, alteres } = analyserAlterations(doc, langue);
  const altPhrase = new Set();
  for (const [a, b] of phrasesAlterees(doc, alteres)) for (let i = a; i < b; i++) altPhrase.add(i);

  const passages = analyserIa(doc, langue, bib, avis.ia || {});
  const analysesIdx = [];
  for (let i = 0; i < n; i++) if (!exclues[i]) analysesIdx.push(i);
  const total = Math.max(analysesIdx.length, 1);

  const sim = new Set();
  for (const i of analysesIdx) if (etiquette[i] && !citeMots.has(i)) sim.add(i);
  const iaMots = new Set();
  const grisMots = new Set();
  if (passages) {
    for (const p of passages) {
      if (p.verdict === "ia") for (let i = p.debut; i < p.fin; i++) iaMots.add(i);
      else if (p.niveauHeuristique === "zone grise") for (let i = p.debut; i < p.fin; i++) grisMots.add(i);
    }
  }
  const alt = new Set();
  for (const i of analysesIdx) if (altPhrase.has(i)) alt.add(i);

  // Moins de MIN_PASSAGES_TAUX passages : un seul passage classé IA ferait
  // 100 %. On montre alors l'indice moyen, sans pourcentage, et l'IA n'entre
  // pas dans le score global.
  const iaCourt = passages != null && passages.length < MIN_PASSAGES_TAUX;
  let iaIndice = null;
  if (passages && passages.length) {
    let poids = 0;
    let somme = 0;
    for (const p of passages) {
      poids += p.mots;
      somme += p.scoreHeuristique * p.mots;
    }
    iaIndice = round(somme / Math.max(poids, 1), 2);
  }
  if (iaCourt) iaMots.clear();

  const parSource = new Map();
  for (const i of sim) {
    const id = etiquette[i].source;
    parSource.set(id, (parSource.get(id) || 0) + 1);
  }
  for (const s of toutes) s.motsCommuns = parSource.get(s.id) || 0;

  const pct = (set) => round((100 * set.size) / total, 1);
  const union = new Set([...sim, ...iaMots, ...alt]);
  let nCite = 0;
  for (const i of analysesIdx) if (citeMots.has(i)) nCite += 1;
  const scores = {
    global: pct(union),
    similitudes: pct(sim),
    ia: passages == null || iaCourt ? null : pct(iaMots),
    iaIndice,
    iaCourt,
    altere: pct(alt),
    citations: round((100 * nCite) / total, 1),
  };

  gardees.forEach((c, i) => {
    c.numero = i + 1;
    c.texteDocument = extrait(doc, c.d0, c.d1, 400);
    const s = toutes.find((x) => x.id === c.source);
    c.texteSource = s && c.s1 > c.s0 ? extrait(s.doc, c.s0, c.s1, 600) : "";
  });

  const kReq = options.requetes ?? Math.max(3, Math.min(15, Math.floor(analysesIdx.length / 200)));
  const sourcesOut = toutes
    .filter((s) => s.motsCommuns)
    .sort((a, b) => b.motsCommuns - a.motsCommuns)
    .map((s) => ({
      id: s.id,
      nom: s.nom,
      titre: s.titre || "",
      url: s.url || "",
      type: s.type,
      motsCommuns: s.motsCommuns,
      partPct: round((100 * s.motsCommuns) / total, 1),
    }));

  return {
    document: doc.nom,
    date: dateFr(),
    langue,
    motsAnalyses: analysesIdx.length,
    bibliographieExclue: !!bib,
    scores,
    couleurs: {
      global: couleurSeuil(scores.global, seuils.sim),
      similitudes: couleurSeuil(scores.similitudes, seuils.sim),
      ia: iaCourt ? (iaIndice >= SEUIL_GRIS ? "orange" : "vert") : couleurSeuil(scores.ia, seuils.ia),
      altere: !scores.altere ? "vert" : scores.altere < 5 ? "orange" : "rouge",
    },
    seuils,
    sources: sourcesOut,
    correspondances: gardees,
    passagesIa: passages,
    alterations: constats,
    reformulationsAVerifier: candidates
      .filter((c) => !(bib && bib[0] <= c.d0 && c.d0 < bib[1]))
      .map((c) => {
        const s = toutes.find((x) => x.id === c.source);
        return {
          ...c,
          phraseDocument: extrait(doc, c.d0, c.d1),
          texteSource: s ? extrait(s.doc, c.s0, c.s1) : "",
        };
      }),
    requetes: requetesWeb(doc, etiquette, exclues, citeMots, kReq),
    doc,
    etiquette,
    cites,
    bib,
    altPhrase,
    iaMots,
    grisMots,
    toutes,
  };
}
