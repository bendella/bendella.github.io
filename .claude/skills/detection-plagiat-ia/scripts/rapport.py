"""Rapport HTML autonome, organisé comme celui de Compilatio :
Synthèse / Points d'intérêt (texte annoté) / Sources / Comparaisons.
Similitudes = surlignage (une couleur par source) ; IA = soulignement
violet ; texte altéré = soulignement ondulé rouge ; citations = texte brun.
"""
import html
import re

PALETTE = ["#ffd166", "#8ecae6", "#b5e48c", "#ffadad", "#cdb4db", "#f4a261", "#90e0ef", "#e9c46a",
           "#a3c4f3", "#ffc6ff"]

CSS = """
:root{--fond:#f6f7f9;--carte:#fff;--texte:#1d2330;--doux:#5b6475;--bord:#dde1e8;--vert:#2e9d5b;--orange:#e08a00;
--rouge:#d64545;--ia:#7b3fe4;--alt:#e03131;--cite:#8b5a2b;--marque:#1d2330}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--fond:#12151b;--carte:#1b2029;--texte:#e6e9ef;
--doux:#9aa3b2;--bord:#2c3340;--ia:#b38cff;--alt:#ff6b6b;--cite:#d9a066;--marque:#111}}
:root[data-theme="dark"]{--fond:#12151b;--carte:#1b2029;--texte:#e6e9ef;--doux:#9aa3b2;--bord:#2c3340;--ia:#b38cff;
--alt:#ff6b6b;--cite:#d9a066;--marque:#111}
*{box-sizing:border-box}body{margin:0;background:var(--fond);color:var(--texte);
font:15px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{background:var(--carte);border-bottom:1px solid var(--bord);padding:16px}
header h1{margin:0;font-size:1.25rem}header p{margin:4px 0 0;color:var(--doux);font-size:.9rem}
nav{position:sticky;top:0;z-index:2;background:var(--carte);border-bottom:1px solid var(--bord);display:flex;gap:4px;
padding:0 12px;overflow-x:auto}nav a{padding:10px 12px;color:var(--doux);text-decoration:none;white-space:nowrap}
nav a:hover{color:var(--texte)}main{max-width:1000px;margin:0 auto;padding:16px}
section{background:var(--carte);border:1px solid var(--bord);border-radius:10px;padding:16px;margin-bottom:16px}
h2{margin:0 0 12px;font-size:1.1rem}.grille{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.tuile{border:1px solid var(--bord);border-radius:8px;padding:10px}.tuile .v{font-size:1.6rem;font-weight:700}
.tuile .l{color:var(--doux);font-size:.85rem}.vert{color:var(--vert)}.orange{color:var(--orange)}.rouge{color:var(--rouge)}
.gris{color:var(--doux)}.avert{border-left:4px solid var(--orange);padding:8px 12px;background:rgba(224,138,0,.08);
border-radius:4px;font-size:.9rem;margin-top:12px}
.doc{font-family:Georgia,"Times New Roman",serif;font-size:1rem;line-height:1.8}.doc p{margin:0 0 .9em}
.s{color:var(--marque);border-radius:3px;padding:0 1px;cursor:pointer}.ia{text-decoration:underline 2px var(--ia);
text-underline-offset:4px}.alt{text-decoration:underline wavy 1.5px var(--alt);text-underline-offset:4px}
.q{color:var(--cite);font-style:italic}.bib{opacity:.55}
.badge{display:inline-block;font:600 .7rem system-ui,sans-serif;padding:1px 6px;border-radius:10px;margin-right:4px;
vertical-align:middle;border:1px solid currentColor}.b-ia{color:var(--ia)}.b-gris{color:var(--orange)}
.legende{display:flex;flex-wrap:wrap;gap:12px;font-size:.85rem;color:var(--doux);margin-bottom:12px}
table{width:100%;border-collapse:collapse;font-size:.9rem}th,td{text-align:left;padding:6px 8px;
border-bottom:1px solid var(--bord);vertical-align:top}th{color:var(--doux);font-weight:600}
.pastille{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:middle;margin-right:6px}
.comp{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0 18px}.comp div{border:1px solid var(--bord);
border-radius:6px;padding:8px;font-size:.9rem}.comp h3{margin:0 0 4px;font-size:.8rem;color:var(--doux)}
@media (max-width:640px){.comp{grid-template-columns:1fr}}
a{color:inherit;overflow-wrap:anywhere}.petit{font-size:.85rem;color:var(--doux)}code{font-size:.85em}
.defil{overflow-x:auto}main,section{min-width:0}.doc,.comp div{overflow-wrap:anywhere}th{white-space:nowrap}
"""


def couleur_seuil(valeur, seuils):
    if valeur is None:
        return "gris"
    bas, haut = seuils
    return "vert" if valeur < bas else ("orange" if valeur < haut else "rouge")


def _pct(v):
    return "n/a" if v is None else f"{v:.0f} %"


def _texte_annote(doc, etiq_sim, couleurs_src, ia_mots, alt_mots, cite_mots, bib, badges):
    """Découpe le texte en segments de mots ayant les mêmes étiquettes."""
    morceaux, pos = ["<p>"], 0
    n = len(doc.tokens)

    def gap(txt):
        parties = re.split(r"\n\s*\n", txt)
        sortie = []
        for k, p in enumerate(parties):
            if k:
                sortie.append("</p><p>")
            sortie.append(html.escape(p).replace("\n", "<br>"))
        return "".join(sortie)

    i = 0
    while i < n:
        c = etiq_sim[i]
        cle = (id(c) if c else None, i in ia_mots, i in alt_mots, i in cite_mots,
               bool(bib and bib[0] <= i < bib[1]))
        j = i + 1
        while j < n and j not in badges and "\n" not in doc.texte[doc.tokens[j - 1][1]:doc.tokens[j][0]] and (id(etiq_sim[j]) if etiq_sim[j] else None, j in ia_mots, j in alt_mots,
                                              j in cite_mots, bool(bib and bib[0] <= j < bib[1])) == cle:
            j += 1
        morceaux.append(gap(doc.texte[pos:doc.tokens[i][0]]))
        if i in badges:
            morceaux.append(badges[i])
        segment = html.escape(doc.texte[doc.tokens[i][0]:doc.tokens[j - 1][1]])
        classes, attrs = [], ""
        if c:
            classes.append("s")
            attrs += f' style="background:{couleurs_src.get(c.source, "#ddd")}"'
            attrs += f' title="{html.escape(c.source)} — similitude {c.type}"'
            attrs += f' onclick="location.hash=\'m{c._num}\'"'
        if cle[1]:
            classes.append("ia")
        if cle[2]:
            classes.append("alt")
        if cle[3]:
            classes.append("q")
        if cle[4]:
            classes.append("bib")
        if classes:
            morceaux.append(f'<span class="{" ".join(classes)}"{attrs}>{segment}</span>')
        else:
            morceaux.append(segment)
        pos = doc.tokens[j - 1][1]
        i = j
    morceaux.append(gap(doc.texte[pos:]))
    morceaux.append("</p>")
    return "".join(morceaux).replace("<p></p>", "")


def generer(res, doc, sources, correspondances, etiq_sim, ia_passages, alt_mots, cite_zones, bib, constats, seuils):
    sc = res["scores"]
    couleurs_src = {s.id: PALETTE[k % len(PALETTE)] for k, s in enumerate(sources)}
    for k, c in enumerate(correspondances, start=1):
        c._num = k
    ia_mots, badges = set(), {}
    for p in ia_passages or []:
        if p["verdict"] == "ia":
            ia_mots.update(range(p["debut"], p["fin"]))
            badges[p["debut"]] = f'<span class="badge b-ia" title="score heuristique {p["score_heuristique"]}">{p["id"]} · IA</span>'
        elif p["niveau_heuristique"] == "zone grise":
            badges[p["debut"]] = f'<span class="badge b-gris" title="score heuristique {p["score_heuristique"]}">{p["id"]} · zone grise</span>'
    cite_mots = {i for (a, b) in cite_zones for i in range(a, b)}

    def tuile(label, val, seuil_cle, note=""):
        if seuil_cle == "neutre":
            cl = "gris"
        elif seuil_cle:
            cl = couleur_seuil(val, seuils[seuil_cle])
        else:
            cl = "vert" if not val else "orange" if val < 5 else "rouge"
        return f'<div class="tuile"><div class="v {cl}">{_pct(val)}</div><div class="l">{label}{note}</div></div>'

    ia_note = "" if sc["ia"] is not None else " (texte < 50 mots : non analysé)"
    synthese = f"""
<section id="synthese"><h2>Synthèse</h2><div class="grille">
{tuile("Textes suspects (global)", sc["global"], "sim")}
{tuile("Similitudes", sc["similitudes"], "sim")}
{tuile("Potentiellement généré par IA", sc["ia"], "ia", ia_note)}
{tuile("Textes altérés / langue non reconnue", sc["altere"], None)}
{tuile("Entre guillemets (citations)", sc["citations"], "neutre")}
</div>
<p class="petit">{res["mots_analyses"]} mots analysés · langue détectée : {res["langue"]} ·
{len(sources)} source(s) comparée(s) · bibliographie {"exclue" if res["bibliographie_exclue"] else "absente ou incluse"}.
Le score global n'est pas la somme des trois scores : un même passage peut être à la fois similaire, IA et altéré.</p>
<div class="avert"><b>Indicateur, pas preuve.</b> Comme chez Compilatio, chaque passage signalé doit être relu et
interprété. Le score IA de cet outil repose sur des indices de style et sur la lecture de Claude : il n'est pas calibré
comme le modèle propriétaire de Compilatio. Les sources web ne sont trouvées que si elles ont été recherchées.</div>
</section>"""

    legende = ('<div class="legende"><span><span class="pastille" style="background:#ffd166"></span>similitude '
               '(couleur = source, clic = comparaison)</span><span class="ia">potentiellement IA</span>'
               '<span class="alt">texte altéré</span><span class="q">entre guillemets</span>'
               '<span class="bib">bibliographie (exclue)</span></div>')
    texte = _texte_annote(doc, etiq_sim, couleurs_src, ia_mots, alt_mots, cite_mots, bib, badges)
    points = f'<section id="points"><h2>Points d\'intérêt</h2>{legende}<div class="doc">{texte}</div></section>'

    lignes = []
    for s in sorted(sources, key=lambda s: -s.mots_communs):
        if not s.mots_communs:
            continue
        lien = f'<a href="{html.escape(s.url)}" target="_blank" rel="noopener">{html.escape(s.url)}</a>' if s.url else ""
        pct = 100 * s.mots_communs / max(res["mots_analyses"], 1)
        lignes.append(f'<tr><td><span class="pastille" style="background:{couleurs_src[s.id]}"></span>{s.id}</td>'
                      f'<td>{html.escape(s.titre or s.nom)}<br><span class="petit">{lien}</span></td>'
                      f'<td>{s.type}</td><td>{pct:.1f} %</td><td>{s.mots_communs}</td></tr>')
    table = ('<div class="defil"><table><tr><th>Réf.</th><th>Source</th><th>Type</th><th>Part du doc.</th><th>Mots</th></tr>'
             + "".join(lignes) + "</table></div>") if lignes else '<p class="petit">Aucune similitude trouvée dans les sources comparées.</p>'
    sources_html = f'<section id="sources"><h2>Sources de similitudes</h2>{table}</section>'

    src_par_id = {s.id: s for s in sources}
    comps = []
    for c in correspondances:
        s = src_par_id.get(c.source)
        cote_src = s.doc.extrait(c.s0, c.s1, 600) if (s and c.s1 > c.s0) else "(phrase retrouvée par recherche web)"
        comps.append(f'<div id="m{c._num}"><b>#{c._num}</b> — {html.escape(c.source)} · {c.type}'
                     f'{" · proximité " + str(c.score) if c.type == "reformulation" else ""}<div class="comp">'
                     f'<div><h3>Document analysé</h3>{html.escape(doc.extrait(c.d0, c.d1, 600))}</div>'
                     f'<div><h3>Source</h3>{html.escape(cote_src)}</div></div></div>')
    comparaisons = (f'<section id="comparaisons"><h2>Comparaison avec les sources</h2>{"".join(comps)}</section>'
                    if comps else "")

    alts = "".join(f"<tr><td>{html.escape(c['type'])}</td><td>{html.escape(c['detail'])}</td></tr>" for c in constats[:200])
    alteration = (f'<section id="alterations"><h2>Textes altérés</h2><div class="defil"><table><tr><th>Type</th><th>Détail</th></tr>{alts}'
                  f'</table></div></section>') if constats else ""

    ia_lignes = "".join(
        f"<tr><td>{p['id']}</td><td>{p['mots']}</td><td>{p['score_heuristique']}</td><td>{p['niveau_heuristique']}</td>"
        f"<td>{html.escape(p['avis_claude'] or '—')}</td><td><b>{p['verdict']}</b></td>"
        f"<td class='petit'>{html.escape(p['raison_claude'] or ', '.join(p['indices']['tics_de_langage'][:4]))}</td></tr>"
        for p in (ia_passages or []))
    ia_html = (f'<section id="ia"><h2>Détail IA par passage</h2><div class="defil"><table><tr><th>Passage</th><th>Mots</th>'
               f'<th>Score heur.</th><th>Niveau heur.</th><th>Avis Claude</th><th>Verdict</th><th>Raison / indices</th></tr>'
               f'{ia_lignes}</table></div></section>') if ia_passages else ""

    nav = ('<nav><a href="#synthese">Synthèse</a><a href="#points">Points d\'intérêt</a><a href="#sources">Sources</a>'
           + ('<a href="#comparaisons">Comparaisons</a>' if comps else "")
           + ('<a href="#ia">IA</a>' if ia_passages else "")
           + ('<a href="#alterations">Altérations</a>' if constats else "") + "</nav>")
    return f"""<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Rapport d'analyse</title>
<style>{CSS}</style></head><body><header><h1>Rapport d'analyse — {html.escape(res["document"])}</h1>
<p>Analyse de similitudes, d'IA et d'altérations · {html.escape(res["date"])}</p></header>{nav}<main>
{synthese}{points}{sources_html}{comparaisons}{ia_html}{alteration}</main></body></html>"""
