#!/usr/bin/env python3
"""Vérifie que chaque piège du rapport de test est repéré.

Lancer : python3 tests/test_analyser.py
"""
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ICI = Path(__file__).resolve().parent
SCRIPT = ICI.parent / "scripts" / "analyser.py"
EXEMPLES = ICI / "exemples"
W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def docx_avec_texte_blanc(chemin: Path):
    """Petit .docx où des lettres en police blanche coupent une phrase copiée."""
    def run(t, blanc=False):
        rpr = '<w:rPr><w:color w:val="FFFFFF"/></w:rPr>' if blanc else ""
        return f'<w:r>{rpr}<w:t xml:space="preserve">{t}</w:t></w:r>'
    paras = [[run("Le lavage sous "), run("x", True), run("tension permet d'éliminer ces "), run("zq", True),
              run("dépôts sans interrompre l'alimentation des clients. J'ai participé à deux chantiers de lavage "
                  "à Sudville, et on a eu des soucis avec la pompe haute pression pendant la deuxième journée.")]]
    corps = "".join("<w:p>" + "".join(r) + "</w:p>" for r in paras)
    with zipfile.ZipFile(chemin, "w") as z:
        z.writestr("[Content_Types].xml",
                   '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/'
                   'content-types"><Default Extension="xml" ContentType="application/xml"/></Types>')
        z.writestr("word/document.xml", f'<w:document xmlns:w="{W}"><w:body>{corps}</w:body></w:document>')


def lancer(*args):
    r = subprocess.run([sys.executable, str(SCRIPT), *map(str, args)], capture_output=True, text=True)
    if r.returncode:
        raise AssertionError(r.stderr)
    return r.stdout


class TestAnalyse(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        avis = {"similitudes": {"C97": {"verdict": "reformulation", "source": "source_web_maintenance.txt"}},
                "ia": {"P1": {"verdict": "humain"}}}
        (cls.tmp / "avis.json").write_text(json.dumps(avis), encoding="utf-8")
        lancer(EXEMPLES / "rapport_test.txt", "--sources", EXEMPLES / "sources", "--out", cls.tmp,
               "--avis", cls.tmp / "avis.json")
        cls.res = json.loads((cls.tmp / "rapport_test.analyse.json").read_text(encoding="utf-8"))

    def test_copie_exacte_retrouvee(self):
        types = [c["type"] for c in self.res["correspondances"]]
        self.assertGreaterEqual(types.count("exacte"), 3)
        self.assertEqual(self.res["sources"][0]["url"], "https://exemple.org/maintenance-postes")

    def test_copie_deguisee_en_cyrillique_retrouvee(self):
        textes = [c["texte_document"] for c in self.res["correspondances"] if c["type"] == "exacte"]
        self.assertTrue(any("zоnеs" in t for t in textes))  # « o » et « e » cyrilliques

    def test_reformulation_validee_par_avis(self):
        self.assertTrue(any(c["type"].startswith("reformulation") for c in self.res["correspondances"]))

    def test_alterations(self):
        types = {a["type"] for a in self.res["alterations"]}
        self.assertIn("lettres d'un autre alphabet", types)
        self.assertIn("caractère invisible", types)
        self.assertGreater(self.res["scores"]["altere"], 0)

    def test_citation_exclue_du_taux(self):
        self.assertGreater(self.res["scores"]["citations"], 0)
        self.assertLess(self.res["scores"]["similitudes"], 40)

    def test_paragraphe_style_chatgpt(self):
        dernier = self.res["passages_ia"][-1]
        self.assertEqual(dernier["niveau_heuristique"], "ia")
        self.assertIn("joue un rôle crucial", dernier["indices"]["tics_de_langage"])

    def test_intro_personnelle_humaine(self):
        p1 = self.res["passages_ia"][0]
        self.assertEqual(p1["verdict"], "humain")
        self.assertEqual(p1["origine_verdict"], "avis de Claude")

    def test_bibliographie_exclue(self):
        self.assertTrue(self.res["bibliographie_exclue"])

    def test_global_pas_une_somme(self):
        s = self.res["scores"]
        self.assertLessEqual(s["global"], s["similitudes"] + s["ia"] + s["altere"])
        self.assertGreaterEqual(s["global"], max(s["similitudes"], s["ia"], s["altere"]))

    def test_rapport_html_et_requetes(self):
        html = (self.tmp / "rapport_test.rapport.html").read_text(encoding="utf-8")
        self.assertIn("Points d'intérêt", html)
        requetes = json.loads((self.tmp / "rapport_test.requetes_web.json").read_text(encoding="utf-8"))
        self.assertTrue(requetes and all(r["requete"].startswith('"') for r in requetes))
        self.assertFalse(any("«" in r["phrase"] or "»" in r["phrase"] for r in requetes))

    def test_docx_texte_blanc(self):
        docx = self.tmp / "devoir.docx"
        docx_avec_texte_blanc(docx)
        lancer(docx, "--sources", EXEMPLES / "sources", "--out", self.tmp)
        res = json.loads((self.tmp / "devoir.analyse.json").read_text(encoding="utf-8"))
        self.assertIn("texte en police blanche", {a["type"] for a in res["alterations"]})
        # la copie reste détectée malgré les lettres cachées
        self.assertTrue(any(c["type"] == "exacte" and "lavage" in c["texte_document"] for c in res["correspondances"]))

    def test_comparaison_croisee(self):
        a, b = self.tmp / "copie_a.txt", self.tmp / "copie_b.txt"
        commun = ("Les isolateurs du poste ont été lavés sous tension au mois de mars par l'équipe de maintenance "
                  "régionale, avec une pompe haute pression montée sur camion. ")
        a.write_text("Première copie. " + commun + "Le reste est différent et parle de la thermographie.", encoding="utf-8")
        b.write_text("Deuxième copie, autre introduction. " + commun + "Ici on parle plutôt des disjoncteurs.",
                     encoding="utf-8")
        lancer(a, b, "--out", self.tmp / "croise")
        res = json.loads((self.tmp / "croise" / "copie_a.analyse.json").read_text(encoding="utf-8"))
        self.assertEqual(res["sources"][0]["type"], "croise")


if __name__ == "__main__":
    unittest.main(verbosity=2)
