/** Fragments HTML des résultats. Tout le texte du document passe par escapeHtml. */
import { lienGoogle } from "./analyse.js?v=20261206r12";
import { annoter, couleursSources, indiceFr, libelleCouleur, niveauIndice, pctFr, AVERTISSEMENT_IA, NOTE_IA_COURT, AVERTISSEMENT_PISTES, NOTE_CITATION, NOTE_RECRITURE } from "./rapport.js?v=20261206r12";
import { CATEGORIES } from "./reecriture.js?v=20261206r12";
import { escapeHtml, urlHttp } from "./util.js?v=20261206r12";
import { nb, t, tn } from "./i18n.js?v=20261206r12";

export function libelleType(type) {
  if (type === "exacte") return t("copie exacte");
  if (type === "reformulation") return t("reformulation légère");
  if (type.startsWith("reformulation profonde")) return t("reformulation confirmée");
  if (type === "web-phrase") return t("phrase retrouvée");
  return t(type);
}

function nombre(n) {
  return nb(n);
}

function signaux(p) {
  const i = p.indices || {};
  const lignes = [];
  if (i.tics_de_langage?.length) {
    lignes.push(t("Formules repérées : {liste}.", { liste: i.tics_de_langage.map((x) => `« ${x} »`).join(", ") }));
  }
  if (i.variation_longueur_phrases != null) {
    lignes.push(t("Variation de longueur des phrases : {v}. Plus ce chiffre est bas, plus le rythme est régulier.", { v: nombre(i.variation_longueur_phrases) }));
  }
  if (i.longueur_moyenne_phrases) lignes.push(t("Longueur moyenne : {v} mots.", { v: nombre(i.longueur_moyenne_phrases) }));
  if (i.part_debuts_par_connecteur) lignes.push(t("Indice de connecteurs en début de phrase : {v}.", { v: nombre(i.part_debuts_par_connecteur) }));
  if (i.enumerations_par_trois) lignes.push(t("Énumérations par trois : {v}.", { v: i.enumerations_par_trois }));
  if (i.indices_humains) lignes.push(t("Indices d’un écrit plus personnel ou irrégulier : {v}.", { v: i.indices_humains }));
  if (!lignes.length) lignes.push(t("Peu de signaux automatiques sur ce passage."));
  return lignes.map((l) => `<li>${escapeHtml(l)}</li>`).join("");
}

function origine(p) {
  return p.origineVerdict === "heuristique" ? t("score automatique") : t("votre lecture");
}

export function legende() {
  return `<ul class="legende">
    <li><span class="pastille" style="background:#ffd166"></span> ${t("similitude (couleur = source)")}</li>
    <li><span class="ia">${t("soulignement violet")}</span> ${t("passage classé IA")}</li>
    <li><span class="gris">${t("soulignement orange")}</span> ${t("zone grise, non comptée dans le %")}</li>
    <li><span class="alt">${t("vague rouge")}</span> ${t("texte altéré")}</li>
    <li><span class="q">${t("italique brun")}</span> ${t("citation entre guillemets")}</li>
  </ul>`;
}

export function panneauIa(res) {
  if (!res) return `<p class="vide">${t("Lancez une analyse pour voir les passages et le pourcentage.")}</p>`;
  if (!res.passagesIa) {
    return `${noteLangue(res)}<div class="avert"><strong>${t("Pas de score.")}</strong> ${t("Le texte compte moins de 50 mots hors bibliographie. Compilatio non plus ne calcule pas d’indice d’IA en dessous de ce seuil.")} ${escapeHtml(t(AVERTISSEMENT_IA))}</div>`;
  }
  const cartes = res.passagesIa.map((p) => `<article class="passage" id="pas-${escapeHtml(p.id)}">
    <header>
      <h3>${escapeHtml(p.id)} <span class="etiquette ${p.niveauHeuristique === "ia" ? "rouge" : p.niveauHeuristique === "zone grise" ? "orange" : "vert"}">${escapeHtml(t(p.niveauHeuristique))}</span></h3>
      <p class="meta">${escapeHtml(tn(p.mots, "{n} mot", "{n} mots"))} · ${t("score")} ${escapeHtml(nombre(p.scoreHeuristique))} · ${t("retenu :")} <strong>${escapeHtml(t(p.verdict))}</strong> (${escapeHtml(origine(p))})</p>
    </header>
    <p class="extrait">${escapeHtml(p.texte)}</p>
    <ul class="signaux">${signaux(p)}</ul>
    <div class="choix" role="group" aria-label="${escapeHtml(t("Votre lecture du passage {id}", { id: p.id }))}">
      <button type="button" data-action="verdict" data-id="${escapeHtml(p.id)}" data-verdict="humain" aria-pressed="${p.avis === "humain" ? "true" : "false"}">${t("Plutôt humain")}</button>
      <button type="button" data-action="verdict" data-id="${escapeHtml(p.id)}" data-verdict="incertain" aria-pressed="${p.avis === "incertain" ? "true" : "false"}">${t("Incertain")}</button>
      <button type="button" data-action="verdict" data-id="${escapeHtml(p.id)}" data-verdict="ia" aria-pressed="${p.avis === "ia" ? "true" : "false"}">${t("Plutôt généré")}</button>
    </div>
  </article>`).join("");
  const court = res.scores.iaCourt
    ? `<div class="avert"><strong>${escapeHtml(t("Texte court : indice {v} ({niveau}).", { v: indiceFr(res.scores.iaIndice), niveau: niveauIndice(res.scores.iaIndice) }))}</strong> ${escapeHtml(t(NOTE_IA_COURT))}</div>`
    : "";
  return `${noteLangue(res)}${court}<div class="avert"><strong>${t("Indicateur, pas une preuve.")}</strong> ${escapeHtml(t(AVERTISSEMENT_IA))} ${t("Le pourcentage ne compte que les passages classés IA (score d’au moins 0,55, ou votre lecture). La zone grise (0,40 à 0,55) est montrée, elle n’entre pas dans le taux tant que vous ne la confirmez pas.")}</div>
  ${legende()}
  <div class="doc">${annoter(res)}</div>
  <h3 class="sous-titre">${t("Passages")}</h3>
  ${cartes}`;
}

export function panneauSim(res) {
  if (!res) return `<p class="vide">${t("Ajoutez une ou plusieurs sources, puis lancez l’analyse. Sans source, seules les pistes de recherche sont proposées.")}</p>`;
  const couleurs = couleursSources(res);
  const lignes = res.sources.map((s) => {
    const href = urlHttp(s.url);
    const lien = href ? `<a href="${escapeHtml(href)}">${escapeHtml(s.url)}</a>` : "";
    return `<tr><td><span class="pastille" style="background:${couleurs[s.id] || "#ddd"}"></span>${escapeHtml(s.id)}</td><td>${escapeHtml(s.titre || s.nom)}<br><span class="meta">${lien}</span></td><td>${escapeHtml(t(s.type))}</td><td>${pctFr(s.partPct)}</td><td>${s.motsCommuns}</td></tr>`;
  }).join("");
  const table = lignes
    ? `<div class="defil"><table><thead><tr><th>${t("Réf.")}</th><th>${t("Source")}</th><th>${t("Type")}</th><th>${t("Part du texte")}</th><th>${t("Mots")}</th></tr></thead><tbody>${lignes}</tbody></table></div>`
    : `<p class="vide">${t("Aucune similitude dans les sources déposées.")}</p>`;
  const comps = res.correspondances.map((c) => `<article class="comparaison" id="cmp-${c.numero}">
    <h3>${t("Correspondance {n}", { n: c.numero })} · ${escapeHtml(c.source)} · ${escapeHtml(libelleType(c.type))}${c.type.startsWith("reformulation") ? ` · ${t("proximité")} ${escapeHtml(nombre(c.score))}` : ""}</h3>
    <div class="cote-a-cote">
      <div><h4>${t("Document analysé")}</h4><p>${escapeHtml(c.texteDocument || "")}</p></div>
      <div><h4>${t("Source")}</h4><p>${escapeHtml(c.texteSource || t("Pas d’extrait de source pour cette phrase."))}</p></div>
    </div>
  </article>`).join("");
    const candidats = (res.reformulationsAVerifier || []).map((c) => `<article class="candidat" id="cand-${escapeHtml(c.id)}">
    <h3>${escapeHtml(c.id)} · ${t("couverture")} ${escapeHtml(nombre(c.couverture))} · ${escapeHtml(c.sourceNom || c.source)}</h3>
    <p class="meta">${c.avis === "reformulation" ? t("Vous avez confirmé cette reformulation : elle entre dans le taux.") : c.avis === "non" ? t("Vous avez écarté cette paire : elle ne compte pas.") : t("Proche, mais pas une copie sûre. Elle ne compte pas tant que vous ne la confirmez pas.")}</p>
    <div class="cote-a-cote">
      <div><h4>${t("Document")}</h4><p>${escapeHtml(c.phraseDocument || "")}</p></div>
      <div><h4>${t("Source")}</h4><p>${escapeHtml(c.texteSource || "")}</p></div>
    </div>
    <div class="choix" role="group" aria-label="${escapeHtml(t("Jugement {id}", { id: c.id }))}">
      <button type="button" data-action="confirmer-ref" data-id="${escapeHtml(c.id)}" aria-pressed="${c.avis === "reformulation" ? "true" : "false"}">${t("C’est une reformulation")}</button>
      <button type="button" data-action="rejeter-ref" data-id="${escapeHtml(c.id)}" aria-pressed="${c.avis === "non" ? "true" : "false"}">${t("Non, même sujet seulement")}</button>
    </div>
  </article>`).join("");
  const pistes = res.requetes.map((r) => `<li><a href="${escapeHtml(lienGoogle(r.phrase))}" target="_blank" rel="noopener noreferrer">${t("Rechercher cette piste sur Google")}<span class="sr"> : ${escapeHtml(r.phrase)}</span></a> <span class="meta">${escapeHtml(tn(r.mots, "{n} mot", "{n} mots"))}</span><blockquote>${escapeHtml(r.phrase)}</blockquote></li>`).join("");
  return `<p class="meta">${t("Vert sous 10&nbsp;%, orange de 10 à 24&nbsp;%, rouge à partir de 25&nbsp;%. Les passages entre guillemets sont retirés du taux. La bibliographie finale aussi, quand elle est reconnue.")}</p>
  ${legende()}
  <div class="doc">${annoter(res)}</div>
  <h3 class="sous-titre">${t("Sources")}</h3>
  ${table}
  ${comps ? `<h3 class="sous-titre">${t("Côte à côte")}</h3>${comps}` : ""}
  ${candidats ? `<h3 class="sous-titre">${t("Reformulations à juger")}</h3><p class="meta">${t("Ces paires partagent l’essentiel des mots porteurs de sens, sans être des copies mot à mot. Elles restent hors du taux tant que vous ne les confirmez pas.")}</p>${candidats}` : ""}
  ${(res.pistesNonVerifiees || []).length ? `<h3 class="sous-titre">${t("Pages lues, phrase absente")}</h3><p class="meta">${t("Ces adresses viennent de la recherche, mais la phrase n’y a pas été retrouvée. Elles ne comptent pas dans le taux.")}</p><ul class="non-verifiees">${res.pistesNonVerifiees.map((p) => `<li>${p.url ? `<a href="${escapeHtml(urlHttp(p.url) || "#")}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.titre || p.url)}</a>` : t("page illisible")} <span class="meta">${escapeHtml(t(p.raison || ""))}</span></li>`).join("")}</ul>` : ""}
  ${res.avertissementWeb ? `<p class="avert">${escapeHtml(res.avertissementWeb)}</p>` : ""}
  <h3 class="sous-titre">${t("Pistes à vérifier sur le web")}</h3>
  <div class="avert"><strong>${t("Pistes, pas une preuve.")}</strong> ${escapeHtml(t(AVERTISSEMENT_PISTES))}</div>
  ${pistes ? `<ol class="pistes">${pistes}</ol>` : `<p class="vide">${t("Pas de fragment assez distinctif dans ce texte.")}</p>`}`;
}

export function panneauAlt(res) {
  if (!res) return `<p class="vide">${t("L’analyse signale les lettres déguisées, les caractères invisibles, les espaces inhabituels, les lettres espacées et, dans un .docx, le texte blanc ou masqué.")}</p>`;
  if (!res.alterations.length) {
    return `<p class="vide">${t("Aucune altération repérée. Un copier-coller depuis certains PDF peut toutefois introduire des caractères invisibles sans intention de masquer quoi que ce soit : lisez le passage avant de conclure.")}</p>${legende()}<div class="doc">${annoter(res)}</div>`;
  }
  const lignes = res.alterations.map((a) => `<tr><td>${escapeHtml(t(a.type))}</td><td>${escapeHtml(a.detail)}</td></tr>`).join("");
  return `<p class="meta">${t("Le pourcentage compte les phrases qui contiennent au moins une altération, pas seulement le mot touché. Un taux élevé se relit passage par passage.")}</p>
  <div class="defil"><table><thead><tr><th>${t("Type")}</th><th>${t("Détail")}</th></tr></thead><tbody>${lignes}</tbody></table></div>
  ${legende()}
  <div class="doc">${annoter(res)}</div>`;
}

export function listeSuggestions(bloc, ignores) {
  if (!bloc) return `<p class="vide">${t("Le brouillon est vide.")}</p>`;
  const visibles = bloc.suggestions.filter((s) => !ignores.has(`${s.categorie}|${s.original}|${s.proposition}`));
  const rythme = bloc.rythme?.uniforme
    ? `<p class="avert">${escapeHtml(t("Rythme très régulier : {n} phrases, environ {moy} mots chacune (de {min} à {max}). Un texte plus parlé alterne phrases courtes et longues.", { n: bloc.rythme.nombre, moy: Math.round(bloc.rythme.moyenne), min: bloc.rythme.min, max: bloc.rythme.max }))}</p>`
    : "";
  if (!visibles.length) {
    return `${rythme}${noteReecriture()}<p class="vide">${bloc.suggestions.length ? t("Toutes les suggestions ont été appliquées ou ignorées.") : t("Rien à signaler avec ces règles. Vous pouvez quand même relire le rythme et les répétitions à l’oreille.")}</p>`;
  }
  const cartes = visibles.map((s) => `<article class="suggestion">
    <p class="etiquette">${escapeHtml(t(CATEGORIES[s.categorie] || s.titre))}</p>
    <h3>${escapeHtml(t(s.titre))}</h3>
    <p>${escapeHtml(t(s.explication))}</p>
    <p class="avant-apres"><span>${escapeHtml(s.original)}</span> <span aria-hidden="true">→</span> <strong>${escapeHtml(s.proposition)}</strong></p>
    <div class="choix">
      <button type="button" data-action="appliquer" data-id="${escapeHtml(s.id)}">${t("Appliquer")}</button>
      <button type="button" class="secondaire" data-action="ignorer" data-id="${escapeHtml(s.id)}">${t("Ignorer")}</button>
    </div>
  </article>`).join("");
  return `${rythme}${noteReecriture()}<p class="meta">${escapeHtml(t(NOTE_RECRITURE))} ${escapeHtml(t(NOTE_CITATION))}</p>${cartes}`;
}

/**
 * Sur une page traduite, rappelle que l'indice d'IA n'est réglé que pour le
 * français et l'anglais (l'interface traduite ne change pas l'analyse).
 */
function noteLangue(res) {
  if (!res || res.langue === "fr" || res.langue === "en") return "";
  return `<div class="avert">${t("Ce texte n’est ni en français ni en anglais. L’indice d’IA n’est réglé que pour ces deux langues : ici, il est encore moins fiable. Les similitudes et les textes altérés restent valables.")}</div>`;
}

/** Les règles de réécriture repèrent des tournures françaises. */
function noteReecriture() {
  const texte = t("Les suggestions de réécriture ne repèrent que des tournures françaises.");
  return texte === "Les suggestions de réécriture ne repèrent que des tournures françaises." ? "" : `<p class="meta">${escapeHtml(texte)}</p>`;
}

export { indiceFr, libelleCouleur, niveauIndice, pctFr };
