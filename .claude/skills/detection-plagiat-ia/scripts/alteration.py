"""Détection des textes altérés (« langues non reconnues » chez Compilatio).

Trois familles de manipulation, invisibles à l'œil nu :
- lettres d'un autre alphabet qui ressemblent à des lettres latines
  (« р » cyrillique à la place de « p ») ;
- caractères invisibles ou espaces exotiques glissés dans les mots ;
- texte masqué dans un .docx (police blanche, attribut masqué, taille
  minuscule), repéré lors de l'extraction.
On signale aussi l'écriture « e s p a c é e » lettre par lettre.
"""
import bisect
import re
import unicodedata

from texte import ESPACES_SUSPECTS, HOMOGLYPHES, INVISIBLES, Document

LIGATURES = set("ﬀﬁﬂﬃﬄﬅﬆ")


def _ecriture(c: str) -> str:
    try:
        return unicodedata.name(c).split(" ")[0]
    except ValueError:
        return "?"


def _nom(c: str) -> str:
    try:
        return unicodedata.name(c)
    except ValueError:
        return f"U+{ord(c):04X}"


def analyser(doc: Document, langue: str):
    """Renvoie (constats, mots_alteres) : liste de constats lisibles et
    ensemble des positions de mots concernées."""
    constats, alteres = [], set()
    alphabet_latin = langue in ("fr", "en", "autre")

    for i, (a, b) in enumerate(doc.tokens):
        mot = doc.texte[a:b]
        invis = [c for c in mot if c in INVISIBLES]
        if invis:
            alteres.add(i)
            constats.append({"type": "caractère invisible", "mot": i,
                             "detail": f"« {mot} » contient {', '.join(sorted({_nom(c) for c in invis}))}"})
        lettres = [c for c in mot if c.isalpha()]
        faux = [c for c in lettres if c in HOMOGLYPHES]
        if faux:
            latines = [c for c in lettres if _ecriture(c) == "LATIN"]
            tout_sosie = len(lettres) >= 2 and len(faux) == len(lettres)
            if latines or (alphabet_latin and tout_sosie):
                alteres.add(i)
                ecr = sorted({_ecriture(c).capitalize() for c in faux})
                constats.append({"type": "lettres d'un autre alphabet", "mot": i,
                                 "detail": f"« {mot} » (lu comme « {doc.norms[i]} ») : "
                                           f"{len(faux)} lettre(s) {'/'.join(ecr)} déguisée(s) en latin"})
        exot = [c for c in mot if c.isalpha() and c not in LIGATURES
                and (0xFF00 <= ord(c) <= 0xFFEF or 0x1D400 <= ord(c) <= 0x1D7FF)]
        if exot:
            alteres.add(i)
            constats.append({"type": "lettres de style Unicode", "mot": i,
                             "detail": f"« {mot} » utilise des lettres pleine chasse ou mathématiques"})

    # Espaces exotiques entre les mots
    starts = [t[0] for t in doc.tokens]
    for m in re.finditer("[" + "".join(ESPACES_SUSPECTS) + "]", doc.texte):
        i = min(bisect.bisect_left(starts, m.start()), len(doc.tokens) - 1)
        if i >= 0 and doc.tokens:
            alteres.add(i)
            constats.append({"type": "espace inhabituel", "mot": i,
                             "detail": f"{_nom(m.group(0))} près de « {doc.texte[doc.tokens[i][0]:doc.tokens[i][1]]} »"})

    # Lettres espacées : « p l a g i a t »
    for m in re.finditer(r"(?<!\w)(?:[^\W\d_] ){4,}[^\W\d_](?!\w)", doc.texte):
        i0 = bisect.bisect_left(starts, m.start())
        i1 = bisect.bisect_left(starts, m.end())
        alteres.update(range(i0, i1))
        constats.append({"type": "lettres espacées", "mot": i0, "detail": f"« {m.group(0)} »"})

    # Texte masqué détecté à l'extraction (.docx)
    for (c0, c1, raison) in doc.masques:
        i0 = max(0, bisect.bisect_right(starts, c0) - 1)
        i1 = bisect.bisect_left(starts, c1)
        touches = [i for i in range(i0, max(i1, i0 + 1)) if i < len(doc.tokens)
                   and doc.tokens[i][0] < c1 and doc.tokens[i][1] > c0]
        if not touches and i0 < len(doc.tokens):  # mot entièrement caché : on marque le mot voisin
            touches = [min(i1, len(doc.tokens) - 1)]
        alteres.update(touches)
        constats.append({"type": raison, "mot": touches[0] if touches else i0,
                         "detail": f"texte caché « {doc.texte[c0:c1][:60]} »"})

    constats.sort(key=lambda c: c["mot"])
    return constats, alteres


def phrases_alterees(doc: Document, alteres):
    """Comme Compilatio, on signale le passage (la phrase) entier."""
    return [(a, b) for (a, b) in doc.phrases if any(i in alteres for i in range(a, b))]
