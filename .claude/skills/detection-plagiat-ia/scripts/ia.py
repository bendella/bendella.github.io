"""Repérage des passages « potentiellement générés par IA ».

Compilatio utilise un modèle de langage entraîné (non public). Ici, on
reproduit la même SORTIE (pourcentage + passages localisés) avec deux
étages :
1. un score heuristique par passage, calculé ci-dessous à partir d'indices
   de style connus des textes d'IA (phrases de longueur régulière, tics de
   langage, connecteurs en début de phrase, énumérations par trois…) ;
2. l'avis de Claude sur chaque passage (fichier avis_ia.json), qui joue le
   rôle du « modèle de langage » et prime sur l'heuristique.

Les poids ci-dessous sont réglés à la main, PAS calibrés sur un corpus :
le score est un indice de tri, pas une probabilité.
"""
import re
import statistics

from texte import Document, est_titre

MIN_MOTS_DOCUMENT = 50      # Compilatio : pas d'analyse IA sous 50 mots
MOTS_PASSAGE_MIN = 40
MOTS_PASSAGE_MAX = 180
SEUIL_IA = 0.55
SEUIL_GRIS = 0.40

TICS = {
    "fr": [
        r"il (?:est|semble) (?:important|essentiel|crucial|primordial|fondamental|n[ée]cessaire) de (?:noter|souligner|rappeler|comprendre|mentionner|pr[ée]ciser)",
        r"il convient de (?:noter|souligner|rappeler|mentionner|pr[ée]ciser)",
        r"il est [àa] noter que",
        r"jou(?:e|ent|ant) un r[ôo]le (?:crucial|essentiel|cl[ée]|majeur|central|primordial|d[ée]terminant|fondamental|pr[ée]pond[ée]rant)",
        r"en constante [ée]volution", r"en perp[ée]tuelle [ée]volution",
        r"[àa] l['’][èe]re (?:du num[ée]rique|num[ée]rique|de l['’]intelligence artificielle|moderne)",
        r"dans (?:un monde|une soci[ée]t[ée]|un contexte) (?:en|o[ùu]|de plus en plus)",
        r"\ben (?:conclusion|r[ée]sum[ée]|somme)\b\s*,",
        r"un (?:large|vaste) (?:[ée]ventail|panel)", r"une (?:myriade|pl[ée]thore|panoplie) de",
        r"tout en (?:garantissant|assurant|pr[ée]servant|favorisant|tenant compte)",
        r"non seulement\b.{0,120}\bmais (?:aussi|[ée]galement)",
        r"s['’]inscri(?:t|vent) dans (?:une|la|le) (?:d[ée]marche|logique|dynamique|perspective|volont[ée])",
        r"(?:v[ée]ritable|r[ée]el) (?:levier|atout|pilier|moteur|catalyseur)",
        r"(?:enjeux?|d[ée]fis?) (?:majeurs?|cruciaux|consid[ée]rables|importants)",
        r"ouvr(?:e|ent|ant) la voie [àa]",
        r"(?:approche|vision) (?:holistique|globale et int[ée]gr[ée]e)",
        r"\bsynergies?\b", r"\bin fine\b", r"en fin de compte",
        r"(?:paysage|[ée]cosyst[èe]me) (?:num[ée]rique|actuel|technologique|[ée]conomique)",
        r"au c(?:œ|oe)ur (?:de|des|du)",
        r"(?:nous|on) (?:explorerons|examinerons|verrons|analyserons|aborderons)",
        r"permet(?:tant|tent)? (?:ainsi )?de (?:mieux )?(?:comprendre|appr[ée]hender|optimiser|renforcer|garantir)",
        r"(?:favoris|renforc|optimis)(?:er|ant) (?:ainsi )?(?:la|le|les|l['’]) ?(?:efficacit[ée]|performance|collaboration|innovation|durabilit[ée])",
        r"de mani[èe]re (?:significative|optimale|efficace|durable|proactive)",
        r"cela (?:permet|souligne|t[ée]moigne|d[ée]montre|illustre)",
        r"(?:t[ée]moigne|t[ée]moignent) de", r"(?:force|il) est de constater",
        r"\bcrucia(?:l|le|les|ux)\b",
    ],
    "en": [
        r"it(?:'s| is) (?:important|crucial|essential|worth) (?:to note|noting|to remember|to consider|mentioning)",
        r"plays? an? (?:crucial|pivotal|vital|key|significant|central|essential) role",
        r"in today['’]s (?:fast-paced|digital|ever-changing|rapidly evolving|modern|interconnected)",
        r"ever-(?:evolving|changing|growing)", r"rapidly evolving",
        r"\bdelv(?:e|es|ing)\b", r"\btapestry\b", r"testament to",
        r"navigat(?:e|ing) the (?:complexities|challenges|landscape)",
        r"\bin conclusion\b\s*,", r"\bin summary\b\s*,", r"\boverall\b\s*,", r"\bultimately\b\s*,",
        r"not only\b.{0,120}\bbut also", r"an? (?:wide|broad|diverse|rich) (?:range|array|variety|spectrum) of",
        r"\b(?:foster(?:ing|s)?|leverag(?:e|es|ing)|harness(?:es|ing)?|streamlin(?:e|es|ing)|underscor(?:e|es|ing)|showcas(?:e|es|ing))\b",
        r"\b(?:seamless(?:ly)?|robust|comprehensive|nuanced|multifaceted|pivotal|paramount|intricate|holistic)\b",
        r"\b(?:landscape|realm|paradigm|synergy)\b", r"\bembark(?:s|ing)? on\b", r"\bserves? as an?\b",
        r"\b(?:additionally|furthermore|moreover)\b\s*,", r"shed(?:s|ding)? light on", r"a (?:deeper|better) understanding",
    ],
}
CONNECTEURS = {
    "fr": r"^(?:de plus|en outre|par ailleurs|ainsi|enfin|en effet|cependant|n[ée]anmoins|toutefois|d['’]une part|d['’]autre part|"
          r"en conclusion|en somme|finalement|premi[èe]rement|deuxi[èe]mement|en r[ée]sum[ée]|par cons[ée]quent|de surcro[îi]t|"
          r"dans ce contexte|dans cette optique|[àa] cet [ée]gard|pour ce faire)\b",
    "en": r"^(?:additionally|furthermore|moreover|however|overall|in conclusion|in summary|ultimately|firstly|secondly|"
          r"consequently|therefore|thus|in addition|notably|importantly|as a result|in this context)\b",
}
MARQUES_HUMAINES = {
    "fr": r"\b(?:j['’]ai|je pense|je crois|[àa] mon avis|perso|franchement|bref|du coup|genre|en gros|voil[àa]|bon,|ben|bah|"
          r"hein|quoi\s*[.!?]|j['’]avoue|on s['’]est|on a (?:fait|vu|eu))\b",
    "en": r"\b(?:i think|i guess|i['’]m|i['’]ve|honestly|basically|kinda|gonna|wanna|anyway|yeah|lol|tbh)\b",
}


def _borne(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))


def _cv(valeurs):
    if len(valeurs) < 2:
        return None
    m = statistics.mean(valeurs)
    return statistics.pstdev(valeurs) / m if m else None


def decouper_passages(doc: Document, zone_exclue=None):
    """Paragraphes regroupés (≥ 40 mots) ou découpés (≤ 180 mots) aux
    frontières de phrases. Les titres sont ignorés."""
    passages, courant = [], []
    ex0, ex1 = zone_exclue or (len(doc.tokens) + 1, len(doc.tokens) + 1)

    def pousser():
        if courant:
            passages.append((courant[0][0], courant[-1][1]))

    for (p0, p1) in doc.paragraphes:
        if p0 >= ex0 and p1 <= ex1:
            continue
        if est_titre(doc, p0, p1):
            pousser()
            courant = []
            continue
        phrases = doc.phrases_dans(p0, p1)
        for ph in phrases:
            courant.append(ph)
            taille = courant[-1][1] - courant[0][0]
            if taille >= MOTS_PASSAGE_MAX:
                pousser()
                courant = []
        if courant and courant[-1][1] - courant[0][0] >= MOTS_PASSAGE_MIN:
            pousser()
            courant = []
    pousser()
    # un dernier passage trop court est rattaché au précédent
    if len(passages) >= 2 and passages[-1][1] - passages[-1][0] < MOTS_PASSAGE_MIN / 2:
        dernier = passages.pop()
        passages[-1] = (passages[-1][0], dernier[1])
    return passages


def _longueurs_phrases(doc, t0, t1):
    return [b - a for (a, b) in doc.phrases_dans(t0, t1) if b - a >= 3]


def score_passage(doc: Document, t0: int, t1: int, langue: str, cv_doc, cv_par):
    texte = doc.texte[doc.tokens[t0][0]:doc.tokens[t1 - 1][1] + 1]
    mots = t1 - t0
    lg = _longueurs_phrases(doc, t0, t1)
    cv = _cv(lg)
    if cv is None or len(lg) < 4:
        cv = cv_doc if cv is None else (cv + (cv_doc or cv)) / 2
    lang = langue if langue in TICS else None

    # La régularité ne veut rien dire sur 2 ou 3 phrases : on la pondère.
    s_regularite = _borne((0.55 - (cv or 0.55)) / 0.30) * min(1.0, len(lg) / 5)
    tics = []
    if lang:
        for rx in TICS[lang]:
            tics += [m.group(0) for m in re.finditer(rx, texte, re.I)]
    s_tics = _borne(len(tics) * 100 / max(mots, 1) / 1.6)

    debuts = [doc.texte[doc.tokens[a][0]:doc.tokens[min(b, a + 6) - 1][1]] for (a, b) in doc.phrases_dans(t0, t1)]
    s_connect = 0.0
    if lang and debuts:
        ratio = sum(1 for d in debuts if re.match(CONNECTEURS[lang], d, re.I)) / len(debuts)
        s_connect = _borne((ratio - 0.10) / 0.30)

    triades = len(re.findall(r"\b\w+(?: \w+){0,3}, \w+(?: \w+){0,3},? (?:et|and|ou|or) \w+", texte))
    s_triades = _borne(triades / max(len(debuts), 1) / 0.5)

    moyenne = statistics.mean(lg) if lg else 0
    s_longueur = 1.0 if 16 <= moyenne <= 32 else 0.3

    s_paragraphes = _borne((0.5 - cv_par) / 0.3) if cv_par is not None else 0.0

    humains = len(re.findall(MARQUES_HUMAINES[lang], texte, re.I)) if lang else 0
    humains += len(re.findall(r"[!?]{2,}|\.\.\.|\s[,.](?!\d)|  +|:\)|;\)|\b\w*(\w)\1{3,}\w*\b", texte))
    humains += sum(1 for d in debuts if d[:1].islower())
    s_humain = _borne(humains * 100 / max(mots, 1) / 2.0)

    score = (0.30 * s_regularite + 0.25 * s_tics + 0.15 * s_connect + 0.10 * s_triades
             + 0.10 * s_longueur + 0.10 * s_paragraphes - 0.30 * s_humain)
    if lang is None:
        score *= 0.6  # sans liste de tics pour cette langue, on reste prudent
    score = round(_borne(score), 2)
    return score, {
        "variation_longueur_phrases": round(cv, 2) if cv is not None else None,
        "longueur_moyenne_phrases": round(moyenne, 1),
        "tics_de_langage": tics[:12],
        "part_debuts_par_connecteur": round(s_connect, 2),
        "enumerations_par_trois": triades,
        "indices_humains": humains,
    }


def niveau(score: float) -> str:
    if score >= SEUIL_IA:
        return "ia"
    if score >= SEUIL_GRIS:
        return "zone grise"
    return "humain"


def analyser(doc: Document, langue: str, zone_exclue=None, avis=None):
    """Renvoie la liste des passages avec score heuristique, avis de Claude
    éventuel et verdict final."""
    avis = avis or {}
    nb_mots = len(doc.tokens) - ((zone_exclue[1] - zone_exclue[0]) if zone_exclue else 0)
    if nb_mots < MIN_MOTS_DOCUMENT:
        return None
    lg_doc = [b - a for (a, b) in doc.phrases if b - a >= 3]
    cv_doc = _cv(lg_doc)
    tailles_par = [b - a for (a, b) in doc.paragraphes if b - a >= 20]
    cv_par = _cv(tailles_par) if len(tailles_par) >= 3 else None

    passages = []
    for k, (t0, t1) in enumerate(decouper_passages(doc, zone_exclue), start=1):
        pid = f"P{k}"
        score, details = score_passage(doc, t0, t1, langue, cv_doc, cv_par)
        heur = niveau(score)
        a = avis.get(pid) or {}
        verdict_claude = (a.get("verdict") or "").lower().strip()
        if verdict_claude in ("ia", "humain"):
            final, origine = verdict_claude, "avis de Claude"
        else:
            final, origine = ("ia" if heur == "ia" else "humain"), "heuristique"
        passages.append({
            "id": pid, "debut": t0, "fin": t1, "mots": t1 - t0,
            "score_heuristique": score, "niveau_heuristique": heur,
            "avis_claude": verdict_claude or None, "raison_claude": a.get("raison"),
            "verdict": final, "origine_verdict": origine,
            "indices": details, "texte": doc.extrait(t0, t1),
        })
    return passages
