/**
 * Similitudes : copie exacte (empreintes de n mots) et reformulation légère
 * (racines des mots porteurs de sens). Port de `scripts/similitudes.py`.
 */
import { round } from "./util.js?v=20261206r12";
import { motsContenu, racine } from "./texte.js?v=20261206r12";

function nbContenu(doc, t0, t1) {
  return motsContenu(doc, t0, t1).length;
}

function cleN(norms, j, n) {
  return norms.slice(j, j + n).join("\u0000");
}

export function similitudesExactes(doc, sources, n = 5, minMots = 8) {
  const index = new Map();
  sources.forEach((src, si) => {
    const nr = src.doc.norms;
    for (let j = 0; j <= nr.length - n; j++) {
      const key = cleN(nr, j, n);
      let arr = index.get(key);
      if (!arr) {
        arr = [];
        index.set(key, arr);
      }
      arr.push([si, j]);
    }
  });
  const res = [];
  const actives = new Map();
  const nd = doc.norms;
  for (let i = 0; i <= nd.length - n; i++) {
    const hits = index.get(cleN(nd, i, n));
    if (!hits) continue;
    for (const [si, j] of hits) {
      const cle = `${si}:${j - i}`;
      if ((actives.get(cle) ?? -1) > i) continue;
      const ns = sources[si].doc.norms;
      let L = n;
      while (i + L < nd.length && j + L < ns.length && nd[i + L] === ns[j + L]) L += 1;
      actives.set(cle, i + L);
      if (L >= minMots && nbContenu(doc, i, i + L) >= 3) {
        res.push({
          source: sources[si].id,
          type: "exacte",
          d0: i,
          d1: i + L,
          s0: j,
          s1: j + L,
          score: 1,
        });
      }
    }
  }
  return res;
}

export function similitudesReformulees(doc, sources, deja, minMotsContenu = 6) {
  const fenetres = [];
  const index = new Map();
  const ajouter = (si, a, b, racines, simple) => {
    const k = fenetres.length;
    fenetres.push({ si, a, b, racines, simple });
    for (const r of racines) {
      let set = index.get(r);
      if (!set) {
        set = new Set();
        index.set(r, set);
      }
      set.add(k);
    }
  };
  sources.forEach((src, si) => {
    const ph = src.doc.phrases;
    ph.forEach(([a, b], k) => {
      const r1 = new Set(motsContenu(src.doc, a, b).map(racine));
      if (r1.size >= 4) ajouter(si, a, b, r1, true);
      if (k + 1 < ph.length) {
        const [, b2] = ph[k + 1];
        const r2 = new Set(r1);
        for (const m of motsContenu(src.doc, ph[k + 1][0], b2)) r2.add(racine(m));
        if (r2.size >= 6) ajouter(si, a, b2, r2, false);
      }
    });
  });
  const confirmees = [];
  const candidates = [];
  for (const [a, b] of doc.phrases) {
    let couverts = 0;
    for (let i = a; i < b; i++) couverts += deja[i] ? 1 : 0;
    if (couverts > 0.5 * (b - a)) continue;
    const racines = new Set(motsContenu(doc, a, b).map(racine));
    if (racines.size < minMotsContenu) continue;
    const compte = new Map();
    for (const r of racines) {
      const ks = index.get(r);
      if (!ks || ks.size > 400) continue;
      for (const k of ks) compte.set(k, (compte.get(k) || 0) + 1);
    }
    let conf = null;
    let cand = null;
    for (const [k, c] of compte) {
      if (c < 4) continue;
      const f = fenetres[k];
      const couverture = c / racines.size;
      const dice = (2 * c) / (racines.size + f.racines.size);
      if (f.simple && couverture >= 0.6 && dice >= 0.5 && (conf == null || dice > conf.dice)) {
        conf = { dice, si: f.si, s0: f.a, s1: f.b };
      }
      if (couverture >= 0.4 && (cand == null || couverture > cand.couverture || (couverture === cand.couverture && dice > cand.dice))) {
        cand = { couverture, dice, si: f.si, s0: f.a, s1: f.b };
      }
    }
    if (conf) {
      confirmees.push({
        source: sources[conf.si].id,
        type: "reformulation",
        d0: a,
        d1: b,
        s0: conf.s0,
        s1: conf.s1,
        score: round(conf.dice, 2),
      });
    } else if (cand) {
      candidates.push({
        id: `C${a}`,
        source: sources[cand.si].id,
        sourceNom: sources[cand.si].nom,
        couverture: round(cand.couverture, 2),
        d0: a,
        d1: b,
        s0: cand.s0,
        s1: cand.s1,
      });
    }
  }
  return { confirmees, candidates };
}

export function trouverPhrase(doc, phraseNorms) {
  const L = phraseNorms.length;
  if (!L) return null;
  for (let i = 0; i <= doc.norms.length - L; i++) {
    if (doc.norms[i] !== phraseNorms[0]) continue;
    let ok = true;
    for (let k = 0; k < L; k++) {
      if (doc.norms[i + k] !== phraseNorms[k]) {
        ok = false;
        break;
      }
    }
    if (ok) return [i, i + L];
  }
  return null;
}

export function analyserSimilitudes(doc, sources, { n = 5, minMots = 8, correspondancesWeb = [], avis = {} } = {}) {
  const corr = similitudesExactes(doc, sources, n, minMots).concat(correspondancesWeb);
  const etiquette = new Array(doc.tokens.length).fill(null);
  const tries = [...corr].sort((a, b) => (b.d1 - b.d0) - (a.d1 - a.d0));
  for (const c of tries) {
    for (let i = c.d0; i < c.d1; i++) if (etiquette[i] == null) etiquette[i] = c;
  }
  const deja = etiquette.map((e) => (e ? 1 : 0));
  const { confirmees, candidates } = similitudesReformulees(doc, sources, deja);
  for (const cand of candidates) {
    const a = avis[cand.id] || {};
    const verdict = String(a.verdict || "").toLowerCase().trim();
    cand.avis = verdict || null;
    const sourceNomAvis = a.source ?? cand.sourceNom;
    if (["reformulation", "oui", "similitude"].includes(verdict) && sourceNomAvis === cand.sourceNom) {
      confirmees.push({
        source: cand.source,
        type: "reformulation profonde",
        d0: cand.d0,
        d1: cand.d1,
        s0: cand.s0,
        s1: cand.s1,
        score: cand.couverture,
      });
    }
  }
  for (const c of confirmees) {
    for (let i = c.d0; i < c.d1; i++) if (etiquette[i] == null) etiquette[i] = c;
  }
  return { correspondances: corr.concat(confirmees), etiquette, candidates };
}
