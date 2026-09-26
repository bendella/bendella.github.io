"""Outils de base : mots, phrases, paragraphes, normalisation.

Tout le reste du skill travaille sur des « positions de mots » (index de
token) afin que similitudes, IA et textes altérés puissent être superposés
dans le rapport, comme dans le rapport Compilatio.
"""
import bisect
import re
import unicodedata
from dataclasses import dataclass, field

# Caractères invisibles utilisés pour casser les mots sans que ça se voie.
INVISIBLES = set(
    "­͏؜ᅟᅠ឴឵᠎​‌‍"
    "‎‏‪‫‬‭‮⁠⁡⁢⁣"
    "⁤⁦⁧⁨⁩ㅤ﻿ﾠ"
)
# Espaces exotiques (les espaces fines insécables U+202F et U+00A0 sont
# normales en typographie française et ne sont pas visées).
ESPACES_SUSPECTS = set("           　")

# Lettres d'autres alphabets qui ressemblent à des lettres latines.
HOMOGLYPHES = {
    # cyrillique minuscules « lookalike »
    "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x",
    "і": "i", "ј": "j", "ѕ": "s", "ԁ": "d", "һ": "h", "ӏ": "l", "ԛ": "q", "ԝ": "w",
    "ѐ": "è", "ё": "ë", "ї": "ï",
    # cyrillique majuscules
    "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O",
    "Р": "P", "С": "C", "Т": "T", "Х": "X", "У": "Y", "І": "I", "Ј": "J", "Ѕ": "S",
    "Ԁ": "D", "Ԛ": "Q", "Ԝ": "W", "Ү": "Y",
    # grec
    "α": "a", "ο": "o", "ρ": "p", "ν": "v", "ι": "i", "κ": "k", "υ": "u", "χ": "x",
    "Α": "A", "Β": "B", "Ε": "E", "Ζ": "Z", "Η": "H", "Ι": "I", "Κ": "K", "Μ": "M",
    "Ν": "N", "Ο": "O", "Ρ": "P", "Τ": "T", "Υ": "Y", "Χ": "X",
    # arménien / divers
    "օ": "o", "ս": "u", "ց": "g", "զ": "q",
}

_INV_CLASS = "".join(sorted(INVISIBLES))
TOKEN_RE = re.compile(r"(?:[^\W_]|[" + re.escape(_INV_CLASS) + r"])+")

STOP_FR = set("""
a à au aux avec ce ces cet cette ceci cela ça dans de des du elle elles en et être eu il ils je la le les leur leurs
lui ma mais me même mes moi mon ne nos notre nous on ou où par pas pour qu que qui sa se ses si son sont sur ta te
tes toi ton tu un une vos votre vous y est été sont était étaient sera seront fait faire comme plus moins très tout
tous toute toutes aussi ainsi donc car or ni cependant entre sans sous vers chez depuis pendant avant après alors
peut peuvent doit doivent cette celui celle ceux celles dont lorsque quand leur afin bien encore déjà
""".split())
STOP_EN = set("""
a an the and or but if of to in on at by for with from as is are was were be been being this that these those it its
he she they them his her their we our you your i me my not no so than then there here which who whom whose what when
where why how all any each both more most other some such only own same too very can will just should would could
into over under about after before between through during also may might must has have had do does did
""".split())
ABREVIATIONS = set("""
m mm mme mlle dr pr st ste etc cf ex fig p pp vol ed éd al art chap n no nº op cit ibid id env approx
av apr j.-c jc mr mrs ms prof inc ltd vs e.g i.e eg ie
""".split())

PONCT_FIN = ".!?…"


def normaliser_mot(mot: str) -> str:
    """Forme de comparaison d'un mot : sans invisibles, sans homoglyphes,
    sans accents, en minuscules. « Рlаgiat » (avec lettres cyrilliques)
    devient donc « plagiat », comme le mot d'origine."""
    s = "".join(HOMOGLYPHES.get(c, c) for c in mot if c not in INVISIBLES)
    s = unicodedata.normalize("NFKC", s).casefold()
    s = unicodedata.normalize("NFD", s)
    return "".join(c for c in s if unicodedata.category(c) != "Mn")


def racine(mot_norm: str) -> str:
    """Racinisation grossière par troncature (efficace pour repérer les
    reformulations légères : détection / détecter / détectée)."""
    return mot_norm[:6] if len(mot_norm) > 6 else mot_norm


@dataclass
class Document:
    nom: str
    texte: str
    tokens: list = field(default_factory=list)       # (debut, fin) en caractères
    norms: list = field(default_factory=list)        # forme normalisée de chaque mot
    phrases: list = field(default_factory=list)      # (tok_debut, tok_fin)
    paragraphes: list = field(default_factory=list)  # (tok_debut, tok_fin)
    masques: list = field(default_factory=list)      # (car_debut, car_fin, raison) texte caché (docx)
    meta: dict = field(default_factory=dict)

    def extrait(self, t0: int, t1: int, maxi: int = 0) -> str:
        if t0 >= t1 or t0 >= len(self.tokens):
            return ""
        s = self.texte[self.tokens[t0][0]:self.tokens[t1 - 1][1]]
        s = re.sub(r"\s+", " ", s)
        if maxi and len(s) > maxi:
            s = s[:maxi].rsplit(" ", 1)[0] + " …"
        return s

    def phrases_dans(self, t0: int, t1: int):
        """Phrases entièrement comprises entre les mots t0 et t1."""
        if "_debuts" not in self.meta:
            self.meta["_debuts"] = [a for (a, _) in self.phrases]
        k = bisect.bisect_left(self.meta["_debuts"], t0)
        res = []
        while k < len(self.phrases) and self.phrases[k][0] < t1:
            if self.phrases[k][1] <= t1:
                res.append(self.phrases[k])
            k += 1
        return res

    def mots_contenu(self, t0: int, t1: int):
        return [self.norms[i] for i in range(t0, t1)
                if len(self.norms[i]) > 2 and self.norms[i] not in STOPWORDS
                and not self.norms[i].isdigit()]


def _fins_de_phrases(texte: str):
    """Positions (en caractères) où une phrase se termine."""
    fins = []
    for m in re.finditer(r"[.!?…]+[\"»”’)\]]*(?=\s+[«\"“(\[]?\s*[A-ZÀ-ÖØ-Þ0-9])", texte):
        avant = texte[max(0, m.start() - 40):m.start()]  # le mot qui précède suffit
        mot = re.search(r"([\w.\-]+)$", avant)
        if m.group(0).startswith(".") and mot:
            w = mot.group(1).lower().strip(".")
            if w in ABREVIATIONS or (len(w) == 1 and w.isalpha()):
                continue
        fins.append(m.end())
    return fins


def construire(nom: str, texte: str, masques=None, meta=None) -> Document:
    doc = Document(nom=nom, texte=texte, masques=masques or [], meta=meta or {})
    cache = bytearray(len(texte))  # 1 = caractère masqué (police blanche…)
    for (c0, c1, _) in doc.masques:
        cache[c0:c1] = b"\x01" * (c1 - c0)
    for m in TOKEN_RE.finditer(texte):
        mot = m.group(0)
        if doc.masques:  # le texte caché est ignoré pour la comparaison
            mot = "".join(c for k, c in enumerate(mot) if not cache[m.start() + k])
        n = normaliser_mot(mot)
        if n:
            doc.tokens.append((m.start(), m.end()))
            doc.norms.append(n)
    starts = [t[0] for t in doc.tokens]

    def tok_index(pos):  # premier mot qui commence à `pos` ou après
        return bisect.bisect_left(starts, pos)

    # Paragraphes : lignes vides si le texte en contient, sinon retours à la ligne.
    sep = r"\n\s*\n" if re.search(r"\n\s*\n", texte) else r"\n"
    bornes_par, debut = [], 0
    for m in re.finditer(sep, texte):
        bornes_par.append((debut, m.start()))
        debut = m.end()
    bornes_par.append((debut, len(texte)))
    for c0, c1 in bornes_par:
        t0, t1 = tok_index(c0), tok_index(c1)
        if t1 > t0:
            doc.paragraphes.append((t0, t1))

    # Phrases : coupées aux fins de phrase ET aux limites de paragraphe.
    coupures = sorted(set(tok_index(p) for p in _fins_de_phrases(texte))
                      | {p[0] for p in doc.paragraphes} | {len(doc.tokens)})
    prec = 0
    for c in coupures:
        if c > prec:
            doc.phrases.append((prec, c))
            prec = c
    return doc


def detecter_langue(doc: Document) -> str:
    fr = sum(1 for n in doc.norms if n in STOP_FR_NORM)
    en = sum(1 for n in doc.norms if n in STOP_EN_NORM)
    total = max(1, len(doc.norms))
    if max(fr, en) / total < 0.12:
        return "autre"
    return "fr" if fr >= en else "en"


# « a » existe dans les deux langues : on l'ignore pour deviner la langue.
STOP_FR_NORM = {normaliser_mot(w) for w in STOP_FR} - {"a"}
STOP_EN_NORM = {normaliser_mot(w) for w in STOP_EN} - {"a"}
STOPWORDS = STOP_FR_NORM | STOP_EN_NORM | {"a"}


def est_titre(doc: Document, t0: int, t1: int) -> bool:
    if t1 - t0 >= 14:
        return False
    fin = doc.texte[doc.tokens[t0][0]:doc.tokens[t1 - 1][1] + 3].rstrip()
    return not fin.endswith(tuple(PONCT_FIN + "»”\""))


RE_BIBLIO = re.compile(
    r"^(?:[\divxlc]+\s*[.)\-–]\s*)?(bibliographie|references?(?: bibliographiques)?|webographie|sitographie|"
    r"sources(?: et references| bibliographiques)?|liste des references|ouvrages cites|works cited|bibliography)\s*:?$"
)
RE_ANNEXE = re.compile(r"^(?:[\divxlc]+\s*[.)\-–]\s*)?(annexes?|appendix|appendices)\b")


def zone_bibliographie(doc: Document):
    """Renvoie (tok_debut, tok_fin) de la bibliographie finale, ou None."""
    n = len(doc.paragraphes)
    for k in range(n // 2, n):
        t0, t1 = doc.paragraphes[k]
        if t1 - t0 > 5:
            continue
        titre = " ".join(doc.norms[t0:t1])
        if RE_BIBLIO.match(titre):
            fin = len(doc.tokens)
            for k2 in range(k + 1, n):
                a0, a1 = doc.paragraphes[k2]
                if a1 - a0 <= 6 and RE_ANNEXE.match(" ".join(doc.norms[a0:a1])):
                    fin = a0
                    break
            return (t0, fin)
    return None


RE_CITATIONS = [
    re.compile(r"«[^»]{1,3000}»"),
    re.compile(r"“[^”]{1,3000}”"),
    re.compile(r"„[^“”]{1,3000}[“”]"),
    re.compile(r"\"[^\"\n]{1,3000}\""),
]


def zones_citations(doc: Document, mini_mots: int = 3):
    """Passages entre guillemets (au moins `mini_mots` mots) en index de tokens."""
    zones = []
    starts = [t[0] for t in doc.tokens]
    for rx in RE_CITATIONS:
        for m in rx.finditer(doc.texte):
            t0 = t1 = bisect.bisect_left(starts, m.start())
            while t1 < len(doc.tokens) and doc.tokens[t1][1] <= m.end():
                t1 += 1
            if t1 - t0 >= mini_mots:
                zones.append((t0, t1))
    zones.sort()
    fusion = []
    for z in zones:
        if fusion and z[0] <= fusion[-1][1]:
            fusion[-1] = (fusion[-1][0], max(fusion[-1][1], z[1]))
        else:
            fusion.append(z)
    return fusion
