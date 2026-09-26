"""Extraction du texte des fichiers : .txt .md .docx .odt .pdf .html.

Pour les .docx, le texte masqué (police blanche, attribut « masqué »,
police minuscule) est conservé dans le texte ET signalé : c'est la
technique classique pour glisser des lettres invisibles entre les mots
afin de tromper un anti-plagiat.
"""
import html
import re
import shutil
import subprocess
import zipfile
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
TXT_NS = "{urn:oasis:names:tc:opendocument:xmlns:text:1.0}"
EXTENSIONS = {".txt", ".md", ".docx", ".odt", ".pdf", ".html", ".htm"}


def lire_fichier_texte(chemin: Path) -> str:
    brut = chemin.read_bytes()
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return brut.decode(enc)
        except UnicodeDecodeError:
            continue
    return brut.decode("utf-8", errors="replace")


def _run_masque(r) -> str:
    rpr = r.find(W + "rPr")
    if rpr is None:
        return ""
    if rpr.find(W + "vanish") is not None or rpr.find(W + "specVanish") is not None:
        return "texte masqué (attribut Word)"
    col = rpr.find(W + "color")
    if col is not None and (col.get(W + "val") or "").upper() in ("FFFFFF", "FFFFFE", "FEFEFE"):
        surl = rpr.find(W + "highlight")
        shd = rpr.find(W + "shd")
        fond_sombre = (surl is not None and surl.get(W + "val") not in (None, "none", "white")) or (
            shd is not None and (shd.get(W + "fill") or "auto").upper() not in ("AUTO", "FFFFFF"))
        if not fond_sombre:
            return "texte en police blanche"
    sz = rpr.find(W + "sz")
    if sz is not None:
        try:
            if int(sz.get(W + "val", "24")) <= 3:  # demi-points : ≤ 1,5 pt
                return "texte en police minuscule"
        except ValueError:
            pass
    return ""


def _docx_parties(xml_bytes, morceaux, masques, pos):
    racine = ET.fromstring(xml_bytes)
    for p in racine.iter(W + "p"):
        for r in p.iter(W + "r"):
            raison = _run_masque(r)
            for el in r:
                if el.tag == W + "t":
                    t = el.text or ""
                elif el.tag == W + "tab":
                    t = "\t"
                elif el.tag in (W + "br", W + "cr"):
                    t = "\n"
                else:
                    continue
                if raison and t.strip():
                    masques.append((pos, pos + len(t), raison))
                morceaux.append(t)
                pos += len(t)
        morceaux.append("\n\n")
        pos += 2
    return pos


def extraire_docx(chemin: Path):
    morceaux, masques, pos = [], [], 0
    with zipfile.ZipFile(chemin) as z:
        noms = z.namelist()
        pos = _docx_parties(z.read("word/document.xml"), morceaux, masques, pos)
        for annexe in ("word/footnotes.xml", "word/endnotes.xml"):
            if annexe in noms:
                pos = _docx_parties(z.read(annexe), morceaux, masques, pos)
    return "".join(morceaux), masques


def extraire_odt(chemin: Path):
    with zipfile.ZipFile(chemin) as z:
        racine = ET.fromstring(z.read("content.xml"))
    morceaux = []

    def parcourir(el):
        if el.text:
            morceaux.append(el.text)
        for enf in el:
            if enf.tag == TXT_NS + "s":
                morceaux.append(" " * int(enf.get(TXT_NS + "c", "1")))
            elif enf.tag == TXT_NS + "tab":
                morceaux.append("\t")
            elif enf.tag == TXT_NS + "line-break":
                morceaux.append("\n")
            else:
                parcourir(enf)
            if enf.tail:
                morceaux.append(enf.tail)

    for el in racine.iter():
        if el.tag in (TXT_NS + "p", TXT_NS + "h"):
            parcourir(el)
            morceaux.append("\n\n")
    return "".join(morceaux), []


class _HTMLTexte(HTMLParser):
    BLOCS = {"p", "div", "br", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "section", "article", "blockquote"}

    def __init__(self):
        super().__init__()
        self.morceaux, self._ignorer = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript", "nav", "footer", "header", "title"):
            self._ignorer += 1
        elif tag in self.BLOCS:
            self.morceaux.append("\n\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "nav", "footer", "header", "title"):
            self._ignorer = max(0, self._ignorer - 1)
        elif tag in self.BLOCS:
            self.morceaux.append("\n\n")

    def handle_data(self, data):
        if not self._ignorer:
            self.morceaux.append(data)


def extraire_html(chemin: Path, brut=None):
    p = _HTMLTexte()
    p.feed(brut if brut is not None else lire_fichier_texte(chemin))
    t = html.unescape("".join(p.morceaux))
    t = re.sub(r"[ \t]+", " ", t)
    return re.sub(r"\n\s*\n(\s*\n)+", "\n\n", t), []


def _reflow_pdf(texte: str) -> str:
    """Recolle les lignes coupées par la mise en page PDF en paragraphes ;
    une ligne courte isolée sans ponctuation finale est traitée comme un titre."""
    lignes = [l.strip() for l in texte.splitlines()]
    longueurs = sorted(len(l) for l in lignes if l)
    if not longueurs:
        return texte
    mediane = longueurs[len(longueurs) // 2]
    fin = re.compile(r"[.!?:;»\"”)]$")
    sortie, courant = [], ""

    def vider():
        nonlocal courant
        if courant:
            sortie.append(courant)
        courant = ""

    for l in lignes:
        if not l:
            vider()
            continue
        court = len(l) < 0.6 * mediane
        if court and not fin.search(l) and (not courant or fin.search(courant)):
            vider()
            sortie.append(l)  # titre
            continue
        if courant.endswith("-") and not courant.endswith(" -"):
            courant = courant[:-1] + l
        else:
            courant = (courant + " " + l).strip()
        if fin.search(l) and len(l) < 0.85 * mediane:
            vider()
    vider()
    return "\n\n".join(sortie)


def extraire_pdf(chemin: Path):
    try:
        from pypdf import PdfReader  # type: ignore
        pages = [p.extract_text() or "" for p in PdfReader(str(chemin)).pages]
        return _reflow_pdf("\n\n".join(pages)), []
    except (KeyboardInterrupt, SystemExit):
        raise
    except BaseException:  # pypdf absent, ou dépendance système cassée (panique pyo3)
        pass
    if shutil.which("pdftotext"):
        sortie = subprocess.run(["pdftotext", "-enc", "UTF-8", str(chemin), "-"],
                                capture_output=True, check=True)
        return _reflow_pdf(sortie.stdout.decode("utf-8", errors="replace")), []
    raise RuntimeError("Lecture PDF impossible : installez pypdf (pip install pypdf) "
                       "ou poppler (pdftotext), ou convertissez le PDF en .docx/.txt.")


def _entete(texte: str):
    """Lit les lignes « URL: … », « TITRE: … », « TYPE: … » en tête de fichier."""
    meta = {}
    while True:
        m = re.match(r"\s*(URL|TITRE|TYPE)\s*:[ \t]*(.*)\r?\n", texte)
        if not m:
            return texte, meta
        meta[m.group(1).lower()] = m.group(2).strip()
        texte = texte[m.end():]


def extraire(chemin) -> tuple:
    """Renvoie (texte, masques, meta). `meta` contient URL/TITRE/TYPE si le
    fichier (.txt, .md, .html) commence par des lignes « URL: … » etc."""
    chemin = Path(chemin)
    ext = chemin.suffix.lower()
    meta = {}
    if ext == ".docx":
        texte, masques = extraire_docx(chemin)
    elif ext == ".odt":
        texte, masques = extraire_odt(chemin)
    elif ext in (".html", ".htm"):
        brut, meta = _entete(lire_fichier_texte(chemin))
        titre = re.search(r"<title[^>]*>(.*?)</title>", brut, re.I | re.S)
        if titre and "titre" not in meta:
            meta["titre"] = html.unescape(re.sub(r"\s+", " ", titre.group(1))).strip()
        texte, masques = extraire_html(chemin, brut)
    elif ext == ".pdf":
        texte, masques = extraire_pdf(chemin)
    else:
        texte, meta = _entete(lire_fichier_texte(chemin))
        masques = []
    return texte.replace("\r\n", "\n").replace("\r", "\n"), masques, meta


def lister_fichiers(chemins):
    """Développe dossiers et fichiers en une liste de fichiers lisibles."""
    fichiers = []
    for c in chemins:
        c = Path(c)
        if c.is_dir():
            fichiers += sorted(f for f in c.rglob("*") if f.is_file() and f.suffix.lower() in EXTENSIONS)
        elif c.is_file():
            fichiers.append(c)
    return fichiers
