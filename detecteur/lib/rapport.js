/**
 * Rapport HTML autonome (téléchargement et impression) et texte annoté.
 * Similitudes en surlignage, IA en soulignement, texte altéré en vague,
 * citations en brun — comme la lecture du rapport Compilatio, sans en être un.
 */
import { lienGoogle } from "./analyse.js?v=20261206r12";
import { CATEGORIES } from "./reecriture.js?v=20261206r12";
import { escapeHtml, urlHttp } from "./util.js?v=20261206r12";
import { LANGUE, nb, t, tn } from "./i18n.js?v=20261206r12";

export const AVERTISSEMENT_IA =
  "Indicateur non calibré, pas une preuve. Ce pourcentage repose sur des indices de style (longueur des phrases, formules passe-partout, connecteurs en tête de phrase). Ce n’est pas le modèle entraîné de Compilatio : un texte généré sobrement peut ne rien déclencher, et un texte humain très normé peut être signalé à tort.";

export const AVERTISSEMENT_PISTES =
  "Pistes à vérifier, pas une preuve. Chaque lien ouvre une recherche Google sur un fragment distinctif. Un résultat ne signifie pas que la phrase figure sur la page : il faut ouvrir la page et comparer le texte.";

export const NOTE_CITATION =
  "Si vous reprenez les mots ou les idées de quelqu’un d’autre, citez la source. Rendre un passage plus clair ne dispense pas de le référencer.";

export const NOTE_RECRITURE =
  "Ces propositions aident à écrire plus clairement et plus naturellement. Elles ne servent pas à rendre un texte indétectable, ni à contourner un logiciel de vérification.";

const PALETTE = ["#ffd166", "#8ecae6", "#b5e48c", "#ffadad", "#cdb4db", "#f4a261", "#90e0ef", "#e9c46a", "#a3c4f3", "#ffc6ff"];

export function couleursSources(res) {
  const couleurs = {};
  (res.toutes || []).forEach((s, i) => {
    couleurs[s.id] = PALETTE[i % PALETTE.length];
  });
  return couleurs;
}

export function pctFr(v) {
  if (v == null) return t("n/d");
  return t("{n} %", { n: nb(v, 1) });
}

/** Indice moyen 0–1 affiché à la place du pourcentage pour un texte court. */
export function indiceFr(v) {
  if (v == null) return t("n/d");
  return nb(v, 2);
}

export function niveauIndice(v) {
  if (v == null) return t("non calculé");
  if (v >= 0.55) return t("indice élevé");
  if (v >= 0.4) return t("indice moyen");
  return t("indice faible");
}

export const NOTE_IA_COURT = "Texte trop court pour un pourcentage d’IA fiable : moins de 3 passages. Un seul passage signalé donnerait 100 %. La page affiche donc l’indice moyen (de 0 à 1) et ne le compte pas dans le score global.";

export function libelleCouleur(c) {
  if (c === "vert") return t("vert");
  if (c === "orange") return t("orange");
  if (c === "rouge") return t("rouge");
  return t("non calculé");
}

function gap(txt) {
  const parties = txt.split(/\n\s*\n/);
  return parties.map((p, k) => `${k ? "</p><p>" : ""}${escapeHtml(p).replace(/\n/g, "<br>")}`).join("");
}

export function annoter(res) {
  const doc = res.doc;
  const etiq = res.etiquette;
  const couleurs = couleursSources(res);
  const ia = res.iaMots || new Set();
  const gris = res.grisMots || new Set();
  const alt = res.altPhrase || new Set();
  const cite = new Set();
  for (const [a, b] of res.cites || []) for (let i = a; i < b; i++) cite.add(i);
  const bib = res.bib;
  const badges = new Map();
  for (const p of res.passagesIa || []) {
    if (p.verdict === "ia") badges.set(p.debut, `<span class="badge b-ia">${escapeHtml(p.id)} · ${t("IA")} ${escapeHtml(nb(p.scoreHeuristique))}</span>`);
    else if (p.niveauHeuristique === "zone grise") badges.set(p.debut, `<span class="badge b-gris">${escapeHtml(p.id)} · ${t("zone grise")} ${escapeHtml(nb(p.scoreHeuristique))}</span>`);
  }
  const morceaux = ["<p>"];
  let pos = 0;
  const n = doc.tokens.length;
  let i = 0;
  while (i < n) {
    const c = etiq[i];
    const cle = [
      c ? c.numero : 0,
      ia.has(i),
      gris.has(i),
      alt.has(i),
      cite.has(i),
      !!(bib && bib[0] <= i && i < bib[1]),
    ].join("|");
    let j = i + 1;
    while (j < n && !badges.has(j) && !doc.texte.slice(doc.tokens[j - 1][1], doc.tokens[j][0]).includes("\n")) {
      const cj = etiq[j];
      const cleJ = [
        cj ? cj.numero : 0,
        ia.has(j),
        gris.has(j),
        alt.has(j),
        cite.has(j),
        !!(bib && bib[0] <= j && j < bib[1]),
      ].join("|");
      if (cleJ !== cle) break;
      j += 1;
    }
    morceaux.push(gap(doc.texte.slice(pos, doc.tokens[i][0])));
    if (badges.has(i)) morceaux.push(badges.get(i));
    const segment = escapeHtml(doc.texte.slice(doc.tokens[i][0], doc.tokens[j - 1][1]));
    const classes = [];
    let attrs = "";
    if (c) {
      classes.push("s");
      const coul = couleurs[c.source] || "#ddd";
      attrs += ` style="background:${coul}"`;
      attrs += ` title="${escapeHtml(`${c.source} — ${t("similitude")} ${t(c.type)}`)}"`;
      if (c.numero) attrs += ` href="#cmp-${c.numero}"`;
    }
    if (ia.has(i)) classes.push("ia");
    if (gris.has(i)) classes.push("gris");
    if (alt.has(i)) classes.push("alt");
    if (cite.has(i)) classes.push("q");
    if (bib && bib[0] <= i && i < bib[1]) classes.push("bib");
    if (classes.length) {
      const balise = c ? "a" : "span";
      morceaux.push(`<${balise} class="${classes.join(" ")}"${attrs}>${segment}</${balise}>`);
    } else morceaux.push(segment);
    pos = doc.tokens[j - 1][1];
    i = j;
  }
  morceaux.push(gap(doc.texte.slice(pos)));
  morceaux.push("</p>");
  return morceaux.join("").replace(/<p><\/p>/g, "");
}

function tuile(label, valeur, couleur, mot = libelleCouleur(couleur), texte = pctFr(valeur)) {
  return `<div class="tuile"><div class="v ${couleur}">${texte}</div><div class="l">${escapeHtml(label)}</div><div class="pastille-mot">${escapeHtml(mot)}</div></div>`;
}

const CSS_RAPPORT = `
:root{--fond:#f6f3ec;--carte:#fffdf8;--texte:#1c1915;--doux:#5e574c;--bord:#e4d9c8;--vert:#0d7a32;--orange:#8a4b08;--rouge:#9f1d1d;--ia:#5b3a8c;--alt:#9f1d1d;--cite:#7a4e1d}
*{box-sizing:border-box}body{margin:0;background:var(--fond);color:var(--texte);font:16px/1.55 "Segoe UI",system-ui,sans-serif}
header{padding:20px 16px;border-bottom:1px solid var(--bord);background:var(--carte)}
header h1{margin:0;font-family:Georgia,Palatino,serif;font-size:1.45rem}
header p{margin:6px 0 0;color:var(--doux)}
nav{display:flex;gap:8px;flex-wrap:wrap;padding:8px 16px;background:var(--carte);border-bottom:1px solid var(--bord)}
nav a{color:var(--texte);text-decoration:none;padding:6px 8px}
main{max-width:980px;margin:0 auto;padding:16px}
section{background:var(--carte);border:1px solid var(--bord);border-radius:12px;padding:16px;margin-bottom:16px}
h2{font-family:Georgia,Palatino,serif;font-size:1.25rem;margin:0 0 12px}
.grille{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.tuile{border:1px solid var(--bord);border-radius:10px;padding:10px}
.tuile .v{font-size:1.6rem;font-weight:700}
.tuile .l{color:var(--doux);font-size:.9rem}
.pastille-mot{font-size:.75rem;text-transform:uppercase;letter-spacing:.04em}
.vert{color:var(--vert)}.orange{color:var(--orange)}.rouge{color:var(--rouge)}.gris{color:var(--doux)}
.avert{border-left:4px solid var(--orange);background:#fbf3e4;padding:10px 12px;border-radius:6px;margin:12px 0}
.doc{font-family:Georgia,Palatino,serif;font-size:1.05rem;line-height:1.75}
.doc p{margin:0 0 .8em}
.s{color:#1c1915;border-radius:3px;padding:0 1px;text-decoration:none}
.ia{text-decoration:underline 2px var(--ia);text-underline-offset:4px}
.gris{text-decoration:underline 2px var(--orange);text-underline-offset:4px}
.alt{text-decoration:underline wavy 1.5px var(--alt);text-underline-offset:5px}
.q{color:var(--cite);font-style:italic}
.bib{opacity:.6}
.badge{display:inline-block;font:600 .72rem "Segoe UI",system-ui,sans-serif;border:1px solid currentColor;border-radius:99px;padding:0 6px;margin-right:4px}
.b-ia{color:var(--ia)}.b-gris{color:var(--orange)}
table{width:100%;border-collapse:collapse;font-size:.92rem}
th,td{text-align:start;padding:6px 8px;border-bottom:1px solid var(--bord);vertical-align:top}
.comp{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:8px 0 16px}
.comp div{border:1px solid var(--bord);border-radius:8px;padding:8px}
.comp h3{margin:0 0 6px;font-size:.8rem;color:var(--doux)}
.petit{color:var(--doux);font-size:.88rem}
a{color:inherit}
@media (max-width:700px){.comp{grid-template-columns:1fr}}
@media print{nav{display:none}body{background:#fff}section{break-inside:avoid}}
`;

export function genererRapport(res, { suggestions = [] } = {}) {
  const sc = res.scores;
  const couleurs = couleursSources(res);
  const iaNote = sc.iaCourt ? ` ${t(NOTE_IA_COURT)}` : sc.ia == null ? ` ${t("(moins de 50 mots : non calculé)")}` : "";
  const synthese = `<section id="synthese"><h2>${t("Synthèse")}</h2><div class="grille">
    ${tuile(t("Textes suspects (global)"), sc.global, res.couleurs.global)}
    ${tuile(t("Similitudes"), sc.similitudes, res.couleurs.similitudes)}
    ${sc.iaCourt
    ? tuile(t("Indice d’IA (texte court)"), null, res.couleurs.ia, niveauIndice(sc.iaIndice), indiceFr(sc.iaIndice))
    : tuile(t("Potentiellement généré par IA"), sc.ia, res.couleurs.ia)}
    ${tuile(t("Textes altérés"), sc.altere, res.couleurs.altere)}
    ${tuile(t("Entre guillemets"), sc.citations, "gris", t("hors taux"))}
  </div>
  <p class="petit">${escapeHtml(t("{mots} mots analysés · langue : {langue} · {sources} source(s) avec un recoupement · bibliographie {bib}.", { mots: nb(res.motsAnalyses), langue: res.langue, sources: res.sources.length, bib: res.bibliographieExclue ? t("exclue du calcul") : t("absente ou incluse") }))} ${t("Le score global n’est pas la somme des trois autres : un même passage peut relever de plusieurs catégories.")}${escapeHtml(iaNote)}</p>
  <p class="petit">${t("Similitudes : vert sous 10&nbsp;%, orange de 10 à 24&nbsp;%, rouge à partir de 25&nbsp;% (seuils publiés par Compilatio). IA : vert sous 20&nbsp;%, orange de 20&nbsp;% à moins de 40&nbsp;%, rouge à partir de 40&nbsp;% (seuils rapportés par des tiers, non confirmés par Compilatio).")}</p>
  <div class="avert"><strong>${t("À lire.")}</strong> ${escapeHtml(t(AVERTISSEMENT_IA))} ${t("Les similitudes ne couvrent que les sources déposées ici, plus les pistes de recherche à vérifier soi-même.")}</div>
  </section>`;

  const legende = `<p class="petit">${t("Surlignage = similitude (une couleur par source). Soulignement violet = passage classé IA. Soulignement orange = zone grise, affichée mais non comptée dans le pourcentage. Vague rouge = texte altéré. Italique brun = citation entre guillemets, retirée du taux de similitudes.")}</p>`;
  const points = `<section id="texte"><h2>${t("Texte annoté")}</h2>${legende}<div class="doc">${annoter(res)}</div></section>`;

  const lignes = res.sources.map((s) => {
    const lien = urlHttp(s.url) ? `<a href="${escapeHtml(urlHttp(s.url))}">${escapeHtml(s.url)}</a>` : "";
    return `<tr><td><span style="background:${couleurs[s.id] || "#ddd"};display:inline-block;width:12px;height:12px;border-radius:3px"></span> ${escapeHtml(s.id)}</td><td>${escapeHtml(s.titre || s.nom)}<br><span class="petit">${lien}</span></td><td>${escapeHtml(t(s.type))}</td><td>${pctFr(s.partPct)}</td><td>${s.motsCommuns}</td></tr>`;
  }).join("");
  const sources = `<section id="sources"><h2>${t("Sources de similitudes")}</h2>${lignes ? `<table><tr><th>${t("Réf.")}</th><th>${t("Source")}</th><th>${t("Type")}</th><th>${t("Part")}</th><th>${t("Mots")}</th></tr>${lignes}</table>` : `<p class="petit">${t("Aucune similitude dans les sources comparées. Déposez des textes de référence, ou suivez les pistes de recherche.")}</p>`}</section>`;

  const comps = res.correspondances.map((c) => `<div id="cmp-${c.numero}"><strong>#${c.numero}</strong> — ${escapeHtml(c.source)} · ${escapeHtml(t(c.type))}${c.type.startsWith("reformulation") ? ` · ${t("proximité")} ${escapeHtml(nb(c.score))}` : ""}<div class="comp"><div><h3>${t("Document")}</h3>${escapeHtml(c.texteDocument || "")}</div><div><h3>${t("Source")}</h3>${escapeHtml(c.texteSource || t("(phrase signalée sans extrait de source)"))}</div></div></div>`).join("");
  const comparaisons = comps ? `<section id="comparaisons"><h2>${t("Comparaison côte à côte")}</h2>${comps}</section>` : "";

  const iaLignes = (res.passagesIa || []).map((p) => `<tr><td>${escapeHtml(p.id)}</td><td>${p.mots}</td><td>${escapeHtml(nb(p.scoreHeuristique))}</td><td>${escapeHtml(t(p.niveauHeuristique))}</td><td>${escapeHtml(t(p.verdict))}</td><td>${escapeHtml((p.indices.tics_de_langage || []).slice(0, 4).join(", ") || "—")}</td></tr>`).join("");
  const ia = res.passagesIa ? `<section id="ia"><h2>${t("Détail par passage")}</h2><div class="avert">${escapeHtml(t(AVERTISSEMENT_IA))}</div><table><tr><th>${t("Passage")}</th><th>${t("Mots")}</th><th>${t("Score")}</th><th>${t("Niveau")}</th><th>${t("Verdict retenu")}</th><th>${t("Indices")}</th></tr>${iaLignes}</table></section>` : `<section id="ia"><h2>${t("Détection IA")}</h2><p>${t("Texte de moins de 50 mots (hors bibliographie) : pas de score, comme le seuil public de Compilatio.")}</p></section>`;

  const alts = res.alterations.map((a) => `<tr><td>${escapeHtml(t(a.type))}</td><td>${escapeHtml(a.detail)}</td></tr>`).join("");
  const alteration = `<section id="alterations"><h2>${t("Textes altérés")}</h2>${alts ? `<table><tr><th>${t("Type")}</th><th>${t("Détail")}</th></tr>${alts}</table>` : `<p class="petit">${t("Aucune altération repérée (homoglyphes, caractères invisibles, espaces exotiques, lettres espacées, texte blanc ou masqué).")}</p>`}</section>`;

  const pistes = res.requetes.map((r) => `<li><a href="${escapeHtml(lienGoogle(r.phrase))}">${t("Rechercher sur Google")}</a> — ${escapeHtml(r.phrase)} <span class="petit">(${escapeHtml(tn(r.mots, "{n} mot", "{n} mots"))})</span></li>`).join("");
  const web = `<section id="pistes"><h2>${t("Pistes de recherche")}</h2><div class="avert">${escapeHtml(t(AVERTISSEMENT_PISTES))}</div>${pistes ? `<ol>${pistes}</ol>` : `<p class="petit">${t("Pas de fragment assez distinctif.")}</p>`}</section>`;

  const sugg = suggestions.length ? `<section id="reecriture"><h2>${t("Pistes de réécriture")}</h2><p>${escapeHtml(t(NOTE_RECRITURE))}</p><p>${escapeHtml(t(NOTE_CITATION))}</p><ul>${suggestions.map((s) => `<li><strong>${escapeHtml(t(CATEGORIES[s.categorie] || s.titre))}.</strong> ${escapeHtml(t(s.explication))}<br><span class="petit">« ${escapeHtml(s.original)} » → « ${escapeHtml(s.proposition)} »</span></li>`).join("")}</ul></section>` : "";

  const dir = LANGUE === "ar" ? ' dir="rtl"' : "";
  return `<!doctype html><html lang="${LANGUE}"${dir}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t("Rapport")} — ${escapeHtml(res.document)}</title><style>${CSS_RAPPORT}</style></head><body>
<header><h1>${t("Rapport")} — ${escapeHtml(res.document)}</h1><p>${t("Similitudes, indices d’écriture automatique et textes altérés")} · ${escapeHtml(res.date)}. ${t("Analyse locale, dans le navigateur.")}</p></header>
<nav><a href="#synthese">${t("Synthèse")}</a><a href="#texte">${t("Texte")}</a><a href="#sources">${t("Sources")}</a><a href="#comparaisons">${t("Comparaisons")}</a><a href="#ia">${t("IA")}</a><a href="#alterations">${t("Altérations")}</a><a href="#pistes">${t("Pistes")}</a></nav>
<main>${synthese}${points}${sources}${comparaisons}${ia}${alteration}${web}${sugg}</main>
<script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a)return;var c=document.getElementById(a.getAttribute("href").slice(1));if(c){e.preventDefault();c.scrollIntoView({behavior:"smooth",block:"start"});}});</script></body></html>`;
}
