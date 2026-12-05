/** Fragments HTML des résultats. Tout le texte du document passe par escapeHtml. */
import { lienGoogle } from "./analyse.js?v=20261205r10";
import { annoter, couleursSources, indiceFr, libelleCouleur, niveauIndice, pctFr, AVERTISSEMENT_IA, NOTE_IA_COURT, AVERTISSEMENT_PISTES, NOTE_CITATION, NOTE_RECRITURE } from "./rapport.js?v=20261205r10";
import { CATEGORIES } from "./reecriture.js?v=20261205r10";
import { escapeHtml, urlHttp } from "./util.js?v=20261205r10";

export function libelleType(type) {
  if (type === "exacte") return "copie exacte";
  if (type === "reformulation") return "reformulation légère";
  if (type.startsWith("reformulation profonde")) return "reformulation confirmée";
  if (type === "web-phrase") return "phrase retrouvée";
  return type;
}

function nombre(n) {
  return String(n).replace(".", ",");
}

function signaux(p) {
  const i = p.indices || {};
  const lignes = [];
  if (i.tics_de_langage?.length) {
    lignes.push(`Formules repérées : ${i.tics_de_langage.map((t) => `« ${t} »`).join(", ")}.`);
  }
  if (i.variation_longueur_phrases != null) {
    lignes.push(`Variation de longueur des phrases : ${nombre(i.variation_longueur_phrases)}. Plus ce chiffre est bas, plus le rythme est régulier.`);
  }
  if (i.longueur_moyenne_phrases) lignes.push(`Longueur moyenne : ${nombre(i.longueur_moyenne_phrases)} mots.`);
  if (i.part_debuts_par_connecteur) lignes.push(`Indice de connecteurs en début de phrase : ${nombre(i.part_debuts_par_connecteur)}.`);
  if (i.enumerations_par_trois) lignes.push(`Énumérations par trois : ${i.enumerations_par_trois}.`);
  if (i.indices_humains) lignes.push(`Indices d’un écrit plus personnel ou irrégulier : ${i.indices_humains}.`);
  if (!lignes.length) lignes.push("Peu de signaux automatiques sur ce passage.");
  return lignes.map((l) => `<li>${escapeHtml(l)}</li>`).join("");
}

function origine(p) {
  return p.origineVerdict === "heuristique" ? "score automatique" : "votre lecture";
}

export function legende() {
  return `<ul class="legende">
    <li><span class="pastille" style="background:#ffd166"></span> similitude (couleur = source)</li>
    <li><span class="ia">soulignement violet</span> passage classé IA</li>
    <li><span class="gris">soulignement orange</span> zone grise, non comptée dans le %</li>
    <li><span class="alt">vague rouge</span> texte altéré</li>
    <li><span class="q">italique brun</span> citation entre guillemets</li>
  </ul>`;
}

export function panneauIa(res) {
  if (!res) return `<p class="vide">Lancez une analyse pour voir les passages et le pourcentage.</p>`;
  if (!res.passagesIa) {
    return `<div class="avert"><strong>Pas de score.</strong> Le texte compte moins de 50 mots hors bibliographie. Compilatio non plus ne calcule pas d’indice d’IA en dessous de ce seuil. ${escapeHtml(AVERTISSEMENT_IA)}</div>`;
  }
  const cartes = res.passagesIa.map((p) => `<article class="passage" id="pas-${escapeHtml(p.id)}">
    <header>
      <h3>${escapeHtml(p.id)} <span class="etiquette ${p.niveauHeuristique === "ia" ? "rouge" : p.niveauHeuristique === "zone grise" ? "orange" : "vert"}">${escapeHtml(p.niveauHeuristique)}</span></h3>
      <p class="meta">${p.mots} mots · score ${escapeHtml(nombre(p.scoreHeuristique))} · retenu : <strong>${escapeHtml(p.verdict)}</strong> (${escapeHtml(origine(p))})</p>
    </header>
    <p class="extrait">${escapeHtml(p.texte)}</p>
    <ul class="signaux">${signaux(p)}</ul>
    <div class="choix" role="group" aria-label="Votre lecture du passage ${escapeHtml(p.id)}">
      <button type="button" data-action="verdict" data-id="${escapeHtml(p.id)}" data-verdict="humain" aria-pressed="${p.avis === "humain" ? "true" : "false"}">Plutôt humain</button>
      <button type="button" data-action="verdict" data-id="${escapeHtml(p.id)}" data-verdict="incertain" aria-pressed="${p.avis === "incertain" ? "true" : "false"}">Incertain</button>
      <button type="button" data-action="verdict" data-id="${escapeHtml(p.id)}" data-verdict="ia" aria-pressed="${p.avis === "ia" ? "true" : "false"}">Plutôt généré</button>
    </div>
  </article>`).join("");
  const court = res.scores.iaCourt
    ? `<div class="avert"><strong>Texte court : indice ${escapeHtml(indiceFr(res.scores.iaIndice))} (${escapeHtml(niveauIndice(res.scores.iaIndice))}).</strong> ${escapeHtml(NOTE_IA_COURT)}</div>`
    : "";
  return `${court}<div class="avert"><strong>Indicateur, pas une preuve.</strong> ${escapeHtml(AVERTISSEMENT_IA)} Le pourcentage ne compte que les passages classés IA (score d’au moins 0,55, ou votre lecture). La zone grise (0,40 à 0,55) est montrée, elle n’entre pas dans le taux tant que vous ne la confirmez pas.</div>
  ${legende()}
  <div class="doc">${annoter(res)}</div>
  <h3 class="sous-titre">Passages</h3>
  ${cartes}`;
}

export function panneauSim(res) {
  if (!res) return `<p class="vide">Ajoutez une ou plusieurs sources, puis lancez l’analyse. Sans source, seules les pistes de recherche sont proposées.</p>`;
  const couleurs = couleursSources(res);
  const lignes = res.sources.map((s) => {
    const href = urlHttp(s.url);
    const lien = href ? `<a href="${escapeHtml(href)}">${escapeHtml(s.url)}</a>` : "";
    return `<tr><td><span class="pastille" style="background:${couleurs[s.id] || "#ddd"}"></span>${escapeHtml(s.id)}</td><td>${escapeHtml(s.titre || s.nom)}<br><span class="meta">${lien}</span></td><td>${escapeHtml(s.type)}</td><td>${pctFr(s.partPct)}</td><td>${s.motsCommuns}</td></tr>`;
  }).join("");
  const table = lignes
    ? `<div class="defil"><table><thead><tr><th>Réf.</th><th>Source</th><th>Type</th><th>Part du texte</th><th>Mots</th></tr></thead><tbody>${lignes}</tbody></table></div>`
    : `<p class="vide">Aucune similitude dans les sources déposées.</p>`;
  const comps = res.correspondances.map((c) => `<article class="comparaison" id="cmp-${c.numero}">
    <h3>Correspondance ${c.numero} · ${escapeHtml(c.source)} · ${escapeHtml(libelleType(c.type))}${c.type.startsWith("reformulation") ? ` · proximité ${escapeHtml(nombre(c.score))}` : ""}</h3>
    <div class="cote-a-cote">
      <div><h4>Document analysé</h4><p>${escapeHtml(c.texteDocument || "")}</p></div>
      <div><h4>Source</h4><p>${escapeHtml(c.texteSource || "Pas d’extrait de source pour cette phrase.")}</p></div>
    </div>
  </article>`).join("");
    const candidats = (res.reformulationsAVerifier || []).map((c) => `<article class="candidat" id="cand-${escapeHtml(c.id)}">
    <h3>${escapeHtml(c.id)} · couverture ${escapeHtml(nombre(c.couverture))} · ${escapeHtml(c.sourceNom || c.source)}</h3>
    <p class="meta">${c.avis === "reformulation" ? "Vous avez confirmé cette reformulation : elle entre dans le taux." : c.avis === "non" ? "Vous avez écarté cette paire : elle ne compte pas." : "Proche, mais pas une copie sûre. Elle ne compte pas tant que vous ne la confirmez pas."}</p>
    <div class="cote-a-cote">
      <div><h4>Document</h4><p>${escapeHtml(c.phraseDocument || "")}</p></div>
      <div><h4>Source</h4><p>${escapeHtml(c.texteSource || "")}</p></div>
    </div>
    <div class="choix" role="group" aria-label="Jugement ${escapeHtml(c.id)}">
      <button type="button" data-action="confirmer-ref" data-id="${escapeHtml(c.id)}" aria-pressed="${c.avis === "reformulation" ? "true" : "false"}">C’est une reformulation</button>
      <button type="button" data-action="rejeter-ref" data-id="${escapeHtml(c.id)}" aria-pressed="${c.avis === "non" ? "true" : "false"}">Non, même sujet seulement</button>
    </div>
  </article>`).join("");
  const pistes = res.requetes.map((r) => `<li><a href="${escapeHtml(lienGoogle(r.phrase))}" target="_blank" rel="noopener noreferrer">Rechercher cette piste sur Google<span class="sr"> : ${escapeHtml(r.phrase)}</span></a> <span class="meta">${r.mots} mots</span><blockquote>${escapeHtml(r.phrase)}</blockquote></li>`).join("");
  return `<p class="meta">Vert sous 10&nbsp;%, orange de 10 à 24&nbsp;%, rouge à partir de 25&nbsp;%. Les passages entre guillemets sont retirés du taux. La bibliographie finale aussi, quand elle est reconnue.</p>
  ${legende()}
  <div class="doc">${annoter(res)}</div>
  <h3 class="sous-titre">Sources</h3>
  ${table}
  ${comps ? `<h3 class="sous-titre">Côte à côte</h3>${comps}` : ""}
  ${candidats ? `<h3 class="sous-titre">Reformulations à juger</h3><p class="meta">Ces paires partagent l’essentiel des mots porteurs de sens, sans être des copies mot à mot. Elles restent hors du taux tant que vous ne les confirmez pas.</p>${candidats}` : ""}
  ${(res.pistesNonVerifiees || []).length ? `<h3 class="sous-titre">Pages lues, phrase absente</h3><p class="meta">Ces adresses viennent de la recherche, mais la phrase n’y a pas été retrouvée. Elles ne comptent pas dans le taux.</p><ul class="non-verifiees">${res.pistesNonVerifiees.map((p) => `<li>${p.url ? `<a href="${escapeHtml(urlHttp(p.url) || "#")}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.titre || p.url)}</a>` : "page illisible"} <span class="meta">${escapeHtml(p.raison || "")}</span></li>`).join("")}</ul>` : ""}
  ${res.avertissementWeb ? `<p class="avert">${escapeHtml(res.avertissementWeb)}</p>` : ""}
  <h3 class="sous-titre">Pistes à vérifier sur le web</h3>
  <div class="avert"><strong>Pistes, pas une preuve.</strong> ${escapeHtml(AVERTISSEMENT_PISTES)}</div>
  ${pistes ? `<ol class="pistes">${pistes}</ol>` : `<p class="vide">Pas de fragment assez distinctif dans ce texte.</p>`}`;
}

export function panneauAlt(res) {
  if (!res) return `<p class="vide">L’analyse signale les lettres déguisées, les caractères invisibles, les espaces inhabituels, les lettres espacées et, dans un .docx, le texte blanc ou masqué.</p>`;
  if (!res.alterations.length) {
    return `<p class="vide">Aucune altération repérée. Un copier-coller depuis certains PDF peut toutefois introduire des caractères invisibles sans intention de masquer quoi que ce soit : lisez le passage avant de conclure.</p>${legende()}<div class="doc">${annoter(res)}</div>`;
  }
  const lignes = res.alterations.map((a) => `<tr><td>${escapeHtml(a.type)}</td><td>${escapeHtml(a.detail)}</td></tr>`).join("");
  return `<p class="meta">Le pourcentage compte les phrases qui contiennent au moins une altération, pas seulement le mot touché. Un taux élevé se relit passage par passage.</p>
  <div class="defil"><table><thead><tr><th>Type</th><th>Détail</th></tr></thead><tbody>${lignes}</tbody></table></div>
  ${legende()}
  <div class="doc">${annoter(res)}</div>`;
}

export function listeSuggestions(bloc, ignores) {
  if (!bloc) return `<p class="vide">Le brouillon est vide.</p>`;
  const visibles = bloc.suggestions.filter((s) => !ignores.has(`${s.categorie}|${s.original}|${s.proposition}`));
  const rythme = bloc.rythme?.uniforme
    ? `<p class="avert">Rythme très régulier : ${bloc.rythme.nombre} phrases, environ ${Math.round(bloc.rythme.moyenne)} mots chacune (de ${bloc.rythme.min} à ${bloc.rythme.max}). Un texte plus parlé alterne phrases courtes et longues.</p>`
    : "";
  if (!visibles.length) {
    return `${rythme}<p class="vide">${bloc.suggestions.length ? "Toutes les suggestions ont été appliquées ou ignorées." : "Rien à signaler avec ces règles. Vous pouvez quand même relire le rythme et les répétitions à l’oreille."}</p>`;
  }
  const cartes = visibles.map((s) => `<article class="suggestion">
    <p class="etiquette">${escapeHtml(CATEGORIES[s.categorie] || s.titre)}</p>
    <h3>${escapeHtml(s.titre)}</h3>
    <p>${escapeHtml(s.explication)}</p>
    <p class="avant-apres"><span>${escapeHtml(s.original)}</span> <span aria-hidden="true">→</span> <strong>${escapeHtml(s.proposition)}</strong></p>
    <div class="choix">
      <button type="button" data-action="appliquer" data-id="${escapeHtml(s.id)}">Appliquer</button>
      <button type="button" class="secondaire" data-action="ignorer" data-id="${escapeHtml(s.id)}">Ignorer</button>
    </div>
  </article>`).join("");
  return `${rythme}<p class="meta">${escapeHtml(NOTE_RECRITURE)} ${escapeHtml(NOTE_CITATION)}</p>${cartes}`;
}

export { indiceFr, libelleCouleur, niveauIndice, pctFr };
