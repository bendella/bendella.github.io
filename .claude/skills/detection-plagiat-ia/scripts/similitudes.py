"""Détection des similitudes, à la manière de Compilatio.

Deux niveaux :
- « exacte » : suites d'au moins `min_mots` mots identiques (après
  normalisation : accents, casse, homoglyphes et invisibles neutralisés),
  trouvées par empreintes de n-grammes (shingles) ;
- « reformulation » : phrase dont la plupart des mots porteurs de sens
  (racinisés) se retrouvent dans une même phrase source, même si l'ordre
  ou quelques mots ont changé.

Les reformulations profondes et les traductions ne sont PAS détectées par
ce script : voir SKILL.md (étape de traduction des sources candidates).
"""
from collections import defaultdict
from dataclasses import dataclass, field

from texte import Document, racine


@dataclass
class Source:
    id: str
    nom: str
    type: str            # local | web | base | croise | traduction
    doc: Document
    url: str = ""
    titre: str = ""
    mots_communs: int = 0
    passages: list = field(default_factory=list)


@dataclass
class Correspondance:
    source: str
    type: str            # exacte | reformulation | web-phrase
    d0: int              # position dans le document analysé (mots)
    d1: int
    s0: int = 0          # position dans la source (mots)
    s1: int = 0
    score: float = 1.0


def _nb_contenu(doc: Document, t0: int, t1: int) -> int:
    return len(doc.mots_contenu(t0, t1))


def similitudes_exactes(doc: Document, sources, n: int = 5, min_mots: int = 8):
    index = defaultdict(list)  # empreinte (hash de n mots) -> positions
    for si, src in enumerate(sources):
        nr = src.doc.norms
        for j in range(len(nr) - n + 1):
            index[hash(tuple(nr[j:j + n]))].append((si, j))

    res, actives = [], {}
    nd = doc.norms
    for i in range(len(nd) - n + 1):
        empreinte = tuple(nd[i:i + n])
        for si, j in index.get(hash(empreinte), ()):
            cle = (si, j - i)
            if actives.get(cle, -1) > i:
                continue  # déjà couvert par une correspondance en cours
            ns = sources[si].doc.norms
            if tuple(ns[j:j + n]) != empreinte:
                continue  # collision de hash
            L = n
            while i + L < len(nd) and j + L < len(ns) and nd[i + L] == ns[j + L]:
                L += 1
            actives[cle] = i + L
            if L >= min_mots and _nb_contenu(doc, i, i + L) >= 3:
                res.append(Correspondance(sources[si].id, "exacte", i, i + L, j, j + L))
    return res


def similitudes_reformulees(doc: Document, sources, deja: list, min_mots_contenu=6):
    """Compare chaque phrase du document aux phrases sources (seules ou par
    deux consécutives) qui partagent des racines de mots porteurs de sens.

    Renvoie (confirmees, candidates) :
    - confirmees : reformulations légères, sûres (≥ 60 % des racines de la
      phrase dans UNE phrase source, et forte proximité globale) ;
    - candidates : reformulations possibles (synonymes, phrases fusionnées),
      à faire juger par Claude, qui tient le rôle de la détection
      « sémantique » de Compilatio Magister+.
    """
    fenetres, index = [], defaultdict(set)

    def ajouter(si, a, b, racines, simple):
        k = len(fenetres)
        fenetres.append((si, a, b, racines, simple))
        for r in racines:
            index[r].add(k)

    for si, src in enumerate(sources):
        ph = src.doc.phrases
        for k, (a, b) in enumerate(ph):
            r1 = {racine(m) for m in src.doc.mots_contenu(a, b)}
            if len(r1) >= 4:
                ajouter(si, a, b, r1, True)
            if k + 1 < len(ph):
                a2, b2 = ph[k + 1]
                r2 = r1 | {racine(m) for m in src.doc.mots_contenu(a2, b2)}
                if len(r2) >= 6:
                    ajouter(si, a, b2, r2, False)

    confirmees, candidates = [], []
    for (a, b) in doc.phrases:
        if sum(deja[a:b]) > 0.5 * (b - a):
            continue
        racines = {racine(m) for m in doc.mots_contenu(a, b)}
        if len(racines) < min_mots_contenu:
            continue
        compte = defaultdict(int)
        for r in racines:
            ks = index.get(r, ())
            if len(ks) > 400:
                continue  # mot trop banal dans les sources pour être discriminant
            for k in ks:
                compte[k] += 1
        conf, cand = None, None
        for k, c in compte.items():
            if c < 4:
                continue
            si, s0, s1, rs, simple = fenetres[k]
            couverture = c / len(racines)
            dice = 2 * c / (len(racines) + len(rs))
            if simple and couverture >= 0.6 and dice >= 0.5 and (conf is None or dice > conf[0]):
                conf = (dice, si, s0, s1)
            if couverture >= 0.4 and (cand is None or (couverture, dice) > cand[0]):
                cand = ((couverture, dice), si, s0, s1)
        if conf:
            dice, si, s0, s1 = conf
            confirmees.append(Correspondance(sources[si].id, "reformulation", a, b, s0, s1, round(dice, 2)))
        elif cand:
            (couv, dice), si, s0, s1 = cand
            candidates.append({"id": f"C{a}", "source": sources[si].id, "source_nom": sources[si].nom,
                               "couverture": round(couv, 2), "d0": a, "d1": b, "s0": s0, "s1": s1})
    return confirmees, candidates


def trouver_phrase(doc: Document, phrase_norms):
    """Position (d0, d1) d'une suite de mots normalisés dans le document."""
    L = len(phrase_norms)
    if not L:
        return None
    for i in range(len(doc.norms) - L + 1):
        if doc.norms[i] == phrase_norms[0] and doc.norms[i:i + L] == phrase_norms:
            return (i, i + L)
    return None


def analyser(doc: Document, sources, n=5, min_mots=8, correspondances_web=(), avis=None):
    """Renvoie (correspondances, etiquette_par_mot, candidates).
    etiquette_par_mot[i] vaut None ou la Correspondance retenue pour le mot i ;
    `avis` = verdicts de Claude sur les reformulations candidates."""
    avis = avis or {}
    corr = similitudes_exactes(doc, sources, n=n, min_mots=min_mots)
    corr += list(correspondances_web)
    etiquette = [None] * len(doc.tokens)
    for c in sorted(corr, key=lambda c: c.d1 - c.d0, reverse=True):
        for i in range(c.d0, c.d1):
            if etiquette[i] is None:
                etiquette[i] = c
    deja = [1 if e else 0 for e in etiquette]
    reform, candidates = similitudes_reformulees(doc, sources, deja)
    for cand in candidates:
        a = avis.get(cand["id"]) or {}
        verdict = (a.get("verdict") or "").lower().strip()
        cand["avis_claude"] = verdict or None
        if verdict in ("reformulation", "oui", "similitude") and a.get("source", cand["source_nom"]) == cand["source_nom"]:
            reform.append(Correspondance(cand["source"], "reformulation profonde (avis Claude)",
                                         cand["d0"], cand["d1"], cand["s0"], cand["s1"], cand["couverture"]))
    for c in reform:
        for i in range(c.d0, c.d1):
            if etiquette[i] is None:
                etiquette[i] = c
    return corr + reform, etiquette, candidates
