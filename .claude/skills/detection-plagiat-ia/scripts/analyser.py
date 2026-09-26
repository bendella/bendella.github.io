#!/usr/bin/env python3
"""Analyse anti-plagiat et anti-IA inspirée de Compilatio.

Exemples :
  python analyser.py rapport.docx --out analyse/
  python analyser.py rapport.docx --sources refs/ --sources analyse/sources_web \\
         --web-hits analyse/web_hits.json --avis analyse/avis_claude.json --out analyse/
  python analyser.py devoirs/*.docx --out analyse/          # comparaison croisée

Sorties (dans --out, pour chaque document <nom>) :
  <nom>.rapport.html     rapport lisible (synthèse, passages, sources)
  <nom>.analyse.json     tous les résultats chiffrés
  <nom>.requetes_web.json  phrases distinctives à chercher sur le web
  <nom>.passages_ia.json   passages à relire pour l'avis IA
  <nom>.reformulations_a_verifier.json  paires phrase/source à juger
"""
import argparse
import json
import re
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import alteration  # noqa: E402
import ia  # noqa: E402
import rapport  # noqa: E402
import similitudes  # noqa: E402
from extraction import extraire, lister_fichiers  # noqa: E402
from texte import (HOMOGLYPHES, INVISIBLES, construire, detecter_langue, est_titre,  # noqa: E402
                   normaliser_mot, zone_bibliographie, zones_citations)


def slug(nom: str) -> str:
    s = re.sub(r"[^\w\-]+", "_", Path(nom).stem, flags=re.UNICODE).strip("_")
    return s[:60] or "document"


def charger_doc(chemin: Path):
    texte, masques, meta = extraire(chemin)
    return construire(chemin.name, texte, masques, meta)


def charger_sources(chemins, type_defaut, exclure=()):
    sources = []
    for f in lister_fichiers(chemins):
        if f.resolve() in exclure:
            continue
        try:
            d = charger_doc(f)
        except Exception as e:  # une source illisible ne doit pas bloquer l'analyse
            print(f"  ! source ignorée ({f.name}) : {e}", file=sys.stderr)
            continue
        if not d.tokens:
            continue
        typ = d.meta.get("type") or ("web" if d.meta.get("url") else type_defaut)
        sources.append(similitudes.Source(id="", nom=f.name, type=typ, doc=d,
                                          url=d.meta.get("url", ""), titre=d.meta.get("titre", "")))
    return sources


def requetes_web(doc, etiq_sim, exclues, cite_mots, k):
    """Phrases distinctives réparties dans tout le document (comme un moteur
    anti-plagiat qui interroge le web par fragments). Une requête ne
    chevauche jamais le bord d'une citation."""
    candidates = []
    for (a, b) in doc.phrases:
        if b - a < 12 or any(exclues[a:b]) or est_titre(doc, a, b):
            continue
        if sum(1 for i in range(a, b) if etiq_sim[i]) > 0.8 * (b - a):
            continue
        L = min(14, b - a)
        meilleur, deb = -1.0, a
        for s in range(a, b - L + 1):
            if len({i in cite_mots for i in range(s, s + L)}) > 1:
                continue
            contenu = doc.mots_contenu(s, s + L)
            score = len(contenu) + sum(1 for m in contenu if len(m) >= 8) + 2 * sum(1 for m in contenu if any(ch.isdigit() for ch in m))
            if score > meilleur:
                meilleur, deb = score, s
        if meilleur >= 0:
            candidates.append((a, deb, deb + L, meilleur))
    if not candidates:
        return []
    k = max(1, min(k, len(candidates)))
    n = len(doc.tokens)
    choisies = []
    for seg in range(k):
        lo, hi = seg * n / k, (seg + 1) * n / k
        dans = [c for c in candidates if lo <= c[0] < hi and c not in choisies]
        if dans:
            choisies.append(max(dans, key=lambda c: c[3]))
    res = []
    for idx, (_, d0, d1, _) in enumerate(choisies, start=1):
        brut = doc.texte[doc.tokens[d0][0]:doc.tokens[d1 - 1][1]]
        propre = "".join(HOMOGLYPHES.get(c, c) for c in brut if c not in INVISIBLES)
        propre = re.sub(r"\s+", " ", propre).strip()
        res.append({"id": f"R{idx}", "phrase": propre, "requete": f"\"{propre}\""})
    return res


def charger_json(chemin):
    if not chemin:
        return None
    return json.loads(Path(chemin).read_text(encoding="utf-8"))


def avis_pour(avis, nom_doc, un_seul):
    """Avis de Claude pour un document : {"ia": {...}, "similitudes": {...}}.
    Le fichier peut aussi regrouper plusieurs documents par nom."""
    if not avis:
        return {}
    if set(avis) <= {"ia", "similitudes"}:
        return avis if un_seul else {}
    return avis.get(nom_doc) or avis.get(slug(nom_doc)) or {}


def analyser_document(chemin, doc, sources, web_hits, avis, args, seuils):
    langue = detecter_langue(doc)
    bib = None if args.garder_biblio else zone_bibliographie(doc)
    n = len(doc.tokens)
    exclues = [bool(bib and bib[0] <= i < bib[1]) for i in range(n)]

    # Correspondances issues de la recherche web (phrase retrouvée sur une page)
    corr_web, sources_web_url = [], {}
    for h in web_hits or []:
        if h.get("document") and h["document"] not in (doc.nom, slug(doc.nom)):
            continue
        phrase = [normaliser_mot(m) for m in re.findall(r"[^\W_]+", h.get("phrase", ""))]
        pos = similitudes.trouver_phrase(doc, [p for p in phrase if p])
        if not pos:
            print(f"  ! phrase web introuvable dans {doc.nom} : {h.get('phrase', '')[:60]}", file=sys.stderr)
            continue
        url = h.get("url", "")
        if url not in sources_web_url:
            d = construire(url or "web", h.get("extrait") or h.get("phrase", ""))
            s = similitudes.Source(id="", nom=url, type="web", doc=d, url=url, titre=h.get("titre", ""))
            sources_web_url[url] = s
        s = sources_web_url[url]
        corr_web.append(similitudes.Correspondance("", "web-phrase", pos[0], pos[1]))
        corr_web[-1]._src = s

    toutes = list(sources)
    for s in sources_web_url.values():
        if not any(t.url and t.url == s.url for t in toutes):
            toutes.append(s)
    for k, s in enumerate(toutes, start=1):
        s.id = f"S{k}"
        s.mots_communs = 0
    for c in corr_web:
        # si la page complète a été fournie en source, on lui rattache la phrase
        s = next((t for t in toutes if t.url and t.url == c._src.url), c._src)
        c.source = s.id

    correspondances, etiq, candidates = similitudes.analyser(
        doc, toutes, n=args.n, min_mots=args.min_mots, correspondances_web=corr_web, avis=avis.get("similitudes"))
    for i in range(n):
        if exclues[i]:
            etiq[i] = None
    correspondances = [c for c in correspondances if any(etiq[i] is c for i in range(c.d0, c.d1))]

    cites = zones_citations(doc)
    cite_mots = {i for (a, b) in cites for i in range(a, b)}
    constats, alt_mots = alteration.analyser(doc, langue)
    alt_phr = {i for (a, b) in alteration.phrases_alterees(doc, alt_mots) for i in range(a, b)}
    passages = ia.analyser(doc, langue, bib, avis.get("ia"))

    analyses = [i for i in range(n) if not exclues[i]]
    total = max(len(analyses), 1)
    sim = {i for i in analyses if etiq[i] and i not in cite_mots}
    ia_m = {i for p in (passages or []) if p["verdict"] == "ia" for i in range(p["debut"], p["fin"])}
    alt = {i for i in analyses if i in alt_phr}
    par_source = {}
    for i in sim:
        par_source[etiq[i].source] = par_source.get(etiq[i].source, 0) + 1
    for s in toutes:
        s.mots_communs = par_source.get(s.id, 0)

    pct = lambda ens: round(100 * len(ens) / total, 1)  # noqa: E731
    res = {
        "document": doc.nom, "date": datetime.now().strftime("%d/%m/%Y %H:%M"), "langue": langue,
        "mots_analyses": len(analyses), "bibliographie_exclue": bool(bib),
        "scores": {
            "global": pct(sim | ia_m | alt), "similitudes": pct(sim),
            "ia": pct(ia_m) if passages is not None else None, "altere": pct(alt),
            "citations": pct({i for i in analyses if i in cite_mots}),
        },
        "couleurs": {
            "similitudes": rapport.couleur_seuil(pct(sim), seuils["sim"]),
            "ia": rapport.couleur_seuil(pct(ia_m) if passages is not None else None, seuils["ia"]),
        },
        "seuils": seuils,
        "sources": [{"id": s.id, "nom": s.nom, "titre": s.titre, "url": s.url, "type": s.type,
                     "mots_communs": s.mots_communs, "part_pct": round(100 * s.mots_communs / total, 1)}
                    for s in sorted(toutes, key=lambda s: -s.mots_communs) if s.mots_communs],
        "correspondances": [{"source": c.source, "type": c.type, "score": c.score,
                             "texte_document": doc.extrait(c.d0, c.d1, 400)} for c in correspondances],
        "passages_ia": passages,
        "alterations": constats,
        "reformulations_a_verifier": [
            {"id": c["id"], "source": c["source"], "source_nom": c["source_nom"], "couverture": c["couverture"],
             "avis_claude": c["avis_claude"], "phrase_document": doc.extrait(c["d0"], c["d1"]),
             "texte_source": next(s for s in toutes if s.id == c["source"]).doc.extrait(c["s0"], c["s1"])}
            for c in candidates if not (bib and bib[0] <= c["d0"] < bib[1])],
        "parametres": {"n": args.n, "min_mots": args.min_mots},
    }
    page = rapport.generer(res, doc, toutes, correspondances, etiq, passages, alt, cites, bib, constats, seuils)
    return res, page, etiq, exclues, cite_mots


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("documents", nargs="+", help="fichier(s) ou dossier(s) à analyser")
    ap.add_argument("--sources", action="append", default=[], help="fichier ou dossier de sources (répétable)")
    ap.add_argument("--base", help="dossier « base de documents » (travaux déjà analysés)")
    ap.add_argument("--ajouter-base", action="store_true", help="ajoute les documents analysés à la base")
    ap.add_argument("--sans-croisement", action="store_true", help="ne compare pas les documents entre eux")
    ap.add_argument("--web-hits", help="JSON des phrases retrouvées sur le web")
    ap.add_argument("--avis", help="JSON des avis de Claude : {\"ia\": {\"P1\": …}, \"similitudes\": {\"C12\": …}}")
    ap.add_argument("--out", default="analyse_plagiat", help="dossier de sortie")
    ap.add_argument("--n", type=int, default=5, help="taille des empreintes (mots)")
    ap.add_argument("--min-mots", type=int, default=8, help="longueur minimale d'une similitude exacte")
    ap.add_argument("--requetes", type=int, default=0, help="nombre de requêtes web (0 = automatique)")
    ap.add_argument("--garder-biblio", action="store_true", help="analyser aussi la bibliographie")
    ap.add_argument("--seuils-sim", default="10,25", help="seuils orange,rouge des similitudes en %% (Compilatio : 10,25)")
    ap.add_argument("--seuils-ia", default="20,40", help="seuils orange,rouge du score IA en %%")
    args = ap.parse_args()

    seuils = {"sim": [float(x) for x in args.seuils_sim.split(",")],
              "ia": [float(x) for x in args.seuils_ia.split(",")]}
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    fichiers = lister_fichiers(args.documents)
    if not fichiers:
        sys.exit("Aucun document lisible trouvé (formats : .docx .odt .pdf .txt .md .html).")
    docs = []
    for f in fichiers:
        try:
            docs.append((f, charger_doc(f)))
        except Exception as e:
            print(f"! {f.name} ignoré : {e}", file=sys.stderr)
    if not docs:
        sys.exit("Aucun document n'a pu être lu.")
    exclure = {f.resolve() for f in fichiers}
    sources_fixes = charger_sources(args.sources, "local", exclure)
    base = []
    if args.base:
        Path(args.base).mkdir(parents=True, exist_ok=True)
        base = charger_sources([args.base], "base", exclure)
    web_hits = charger_json(args.web_hits) or []
    avis = charger_json(args.avis) or {}

    for f, doc in docs:
        autres = [] if args.sans_croisement else [
            similitudes.Source(id="", nom=d.nom, type="croise", doc=d) for g, d in docs if g != f]
        base_doc = [s for s in base if Path(s.nom).stem != slug(doc.nom)]
        sources = [similitudes.Source(id="", nom=s.nom, type=s.type, doc=s.doc, url=s.url, titre=s.titre)
                   for s in sources_fixes + base_doc] + autres
        res, page, etiq, exclues, cite_mots = analyser_document(f, doc, sources, web_hits, avis_pour(avis, doc.nom, len(docs) == 1), args, seuils)
        nom = slug(doc.nom)
        (out / f"{nom}.rapport.html").write_text(page, encoding="utf-8")
        (out / f"{nom}.analyse.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
        k = args.requetes or max(3, min(15, res["mots_analyses"] // 200))
        (out / f"{nom}.requetes_web.json").write_text(
            json.dumps(requetes_web(doc, etiq, exclues, cite_mots, k), ensure_ascii=False, indent=1), encoding="utf-8")
        a_relire = [{"id": p["id"], "score_heuristique": p["score_heuristique"], "niveau_heuristique": p["niveau_heuristique"],
                     "indices": p["indices"], "texte": p["texte"]} for p in (res["passages_ia"] or [])]
        (out / f"{nom}.passages_ia.json").write_text(json.dumps(a_relire, ensure_ascii=False, indent=1), encoding="utf-8")
        (out / f"{nom}.reformulations_a_verifier.json").write_text(
            json.dumps(res["reformulations_a_verifier"], ensure_ascii=False, indent=1), encoding="utf-8")

        sc = res["scores"]
        print(f"\n## {doc.nom}  ({res['mots_analyses']} mots, langue : {res['langue']})")
        print(f"Global {sc['global']} % | Similitudes {sc['similitudes']} % ({res['couleurs']['similitudes']}) | "
              f"IA {'n/a' if sc['ia'] is None else str(sc['ia']) + ' %'} ({res['couleurs']['ia']}) | "
              f"Altéré {sc['altere']} % | Citations {sc['citations']} %")
        for s in res["sources"][:8]:
            print(f"  {s['id']} {s['part_pct']:>5} %  [{s['type']}] {s['titre'] or s['nom']} {s['url']}")
        if res["alterations"]:
            print(f"  ⚠ {len(res['alterations'])} altération(s) : " + "; ".join(c['detail'] for c in res['alterations'][:3]))
        if res["passages_ia"]:
            gris = [p["id"] for p in res["passages_ia"] if p["niveau_heuristique"] != "humain"]
            print(f"  Passages IA/zone grise (heuristique) : {', '.join(gris) or 'aucun'} sur {len(res['passages_ia'])}")
        sans_avis_c = sum(1 for c in res["reformulations_a_verifier"] if not c["avis_claude"])
        sans_avis_p = sum(1 for p in (res["passages_ia"] or []) if not p["avis_claude"])
        print(f"  À faire : {sans_avis_c} reformulation(s) à juger, {sans_avis_p} passage(s) IA sans avis de Claude")
        print(f"  → {out / (nom + '.rapport.html')}")

        if args.base and args.ajouter_base:
            cible = Path(args.base) / f"{nom}.txt"
            cible.write_text(f"TITRE: {doc.nom}\nTYPE: base\n{doc.texte}", encoding="utf-8")
    if args.base and args.ajouter_base:
        print(f"\nDocuments ajoutés à la base : {args.base}")


if __name__ == "__main__":
    main()
