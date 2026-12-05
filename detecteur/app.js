import { analyserDocument, chargerTexte } from "./lib/analyse.js?v=20261205r11";
import { classerPages, RECHERCHE_URL_DEFAUT } from "./lib/web.js?v=20261205r11";
import { EXEMPLE_DOCUMENT, EXEMPLE_SOURCE, EXEMPLE_SOURCE_NOM } from "./lib/exemple.js?v=20261205r11";
import { decoderTexte, ouvrirFichier } from "./lib/extraction.js?v=20261205r11";
import { genererRapport } from "./lib/rapport.js?v=20261205r11";
import { appliquerSuggestion, suggerer } from "./lib/reecriture.js?v=20261205r11";
import { nb, t, tn } from "./lib/i18n.js?v=20261205r11";
import { indiceFr, listeSuggestions, niveauIndice, panneauAlt, panneauIa, panneauSim, pctFr, libelleCouleur } from "./lib/vue.js?v=20261205r11";

const $ = (sel) => document.querySelector(sel);
const ONGLET_IDS = ["texte", "ia", "sim", "alt", "reecriture", "rapport"];
const FOURNISSEURS = {
  openrouter: { base: "https://openrouter.ai/api/v1", modele: "openai/gpt-4o-mini" },
  openai: { base: "https://api.openai.com/v1", modele: "gpt-4o-mini" },
  mistral: { base: "https://api.mistral.ai/v1", modele: "mistral-small-latest" },
  groq: { base: "https://api.groq.com/openai/v1", modele: "llama-3.3-70b-versatile" },
  autre: { base: "", modele: "" },
};
const CLE_LLM = "detecteur.llm.v1";
const CLE_THEME = "detecteur.theme";
const CONSIGNE = t(`Tu aides un auteur à rendre son texte plus clair, plus concret et plus naturel.
Conserve le sens, les faits, les chiffres, les noms propres et les citations.
Ne retire pas une source citée. Si une idée vient d'autrui, garde la mention de la source.
N'essaie pas de rendre le texte indétectable ni de contourner un logiciel anti-plagiat ou un détecteur d'écriture automatique.
Évite les formules creuses, les connecteurs mécaniques et les phrases toutes de la même longueur.
Préfère des verbes concrets. Réponds uniquement par le texte réécrit, sans préambule.`);
const REFUS_CONSIGNE = /(ind[ée]tectable|undetectable|bypass|contourn\w*\s+(compilatio|turnitin|le d[ée]tecteur|la d[ée]tection)|[ée]chapper\s+[àa]\s+(compilatio|turnitin|la d[ée]tection))/i;

const etat = {
  nom: "texte.txt",
  pret: null,
  sources: [],
  prochain: 1,
  resultat: null,
  avis: { ia: {}, similitudes: {} },
  brouillonSale: false,
  ignores: new Set(),
  bloc: null,
  llmTexte: "",
  sourcesWeb: [],
  pistesNonVerifiees: [],
  avertissementWeb: "",
  rechercheEnCours: false,
};

function mots(texte) {
  return (texte.match(/[\p{L}\p{M}]+/gu) || []).length;
}

function dire(message, erreur = false) {
  const zone = $("#statut");
  if (!zone) return;
  zone.textContent = message;
  zone.dataset.etat = erreur ? "erreur" : "";
}

function messageFichier(err) {
  // Une erreur de programmation (TypeError…) n'a rien à dire à l'utilisateur
  // en l'état : on explique quoi faire et on garde le détail pour le signalement.
  if (err instanceof TypeError || err instanceof RangeError || err instanceof ReferenceError) {
    return t("Ce fichier n’a pas pu être lu à cause d’une erreur de l’outil. Copiez-collez le texte en attendant, et signalez-le via la page Contact (détail : {detail}).", { detail: err.message });
  }
  if (err && typeof err.message === "string" && err.message) return err.message;
  if (err && err.name) return err.name;
  return t("Fichier illisible.");
}

function onglet(id) {
  for (const cle of ONGLET_IDS) {
    const tab = $(`#tab-${cle}`);
    const pan = $(`#pan-${cle}`);
    const on = cle === id;
    tab.setAttribute("aria-selected", on ? "true" : "false");
    tab.tabIndex = on ? 0 : -1;
    pan.hidden = !on;
  }
  if (id === "reecriture") preparerBrouillon();
  if (id === "rapport") remplirRapport();
}

function majCompteur() {
  const n = mots($("#texte").value);
  $("#compteur").textContent = tn(n, "{n} mot", "{n} mots");
}

function dessinerSources() {
  const root = $("#sources");
  if (!etat.sources.length) {
    root.innerHTML = `<p class="vide">${t("Aucune source pour l’instant.")}</p>`;
    return;
  }
  root.innerHTML = etat.sources.map((s) => `<article class="source-carte" data-source="${s.id}">
    <div class="rangee"><h3>${t("Source")}</h3><button type="button" class="secondaire" data-action="retirer-source" data-id="${s.id}">${t("Retirer")}</button></div>
    <label>${t("Nom")} <input class="source-nom" type="text" value=""></label>
    <label>${t("Texte")} <textarea class="source-texte"></textarea></label>
    <label class="depot">${t("Remplacer par un fichier")} <input class="source-fichier" type="file" accept=".txt,.md,.html,.htm,.docx,.pdf,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label>
  </article>`).join("");
  for (const s of etat.sources) {
    const art = root.querySelector(`[data-source="${s.id}"]`);
    art.querySelector(".source-nom").value = s.nom;
    art.querySelector(".source-texte").value = s.texte;
  }
}

function ajouterSource(nom = "", texte = "", pret = null) {
  etat.sources.push({ id: etat.prochain, nom, texte, pret });
  etat.prochain += 1;
  dessinerSources();
}

function documentPrincipal() {
  const texte = $("#texte").value;
  if (etat.pret && etat.pret.texte === texte) return etat.pret.doc;
  return chargerTexte(etat.nom || "texte.txt", texte).doc;
}

function sourcesPretes() {
  const pretes = [];
  for (const s of etat.sources) {
    const art = document.querySelector(`[data-source="${s.id}"]`);
    if (!art) continue;
    const nom = art.querySelector(".source-nom").value.trim() || s.nom || `source-${s.id}.txt`;
    const texte = art.querySelector(".source-texte").value;
    s.nom = nom;
    s.texte = texte;
    if (!texte.trim() && !s.pret) continue;
    if (s.pret && s.pret.texte === texte) {
      pretes.push({ ...s.pret, nom: nom || s.pret.nom });
    } else {
      const charge = chargerTexte(nom, texte);
      if (charge.doc.tokens.length) pretes.push(charge);
    }
  }
  const deja = new Set(pretes.map((s) => s.url).filter(Boolean));
  for (const s of etat.sourcesWeb) {
    if (s.url && deja.has(s.url)) continue;
    if (s.doc?.tokens?.length) pretes.push(s);
  }
  return pretes;
}

function tuile(label, valeur, couleur, mot = libelleCouleur(couleur), texte = pctFr(valeur)) {
  return `<div class="tuile"><div class="v ${couleur}">${texte}</div><div class="l">${label}</div><div class="mot">${mot}</div></div>`;
}

function dessinerScores() {
  const zone = $("#scores");
  const res = etat.resultat;
  if (!res) {
    zone.hidden = true;
    zone.innerHTML = "";
    return;
  }
  const s = res.scores;
  zone.hidden = false;
  zone.innerHTML = [
    tuile(t("Textes suspects"), s.global, res.couleurs.global),
    tuile(t("Similitudes"), s.similitudes, res.couleurs.similitudes),
    s.iaCourt
      ? tuile(t("Indice d’IA (texte court)"), null, res.couleurs.ia, niveauIndice(s.iaIndice), indiceFr(s.iaIndice))
      : tuile(t("Indice d’IA"), s.ia, res.couleurs.ia),
    tuile(t("Textes altérés"), s.altere, res.couleurs.altere),
    tuile(t("Citations"), s.citations, "gris", t("hors taux")),
  ].join("");
}

function dessinerResultats() {
  $("#pan-ia").innerHTML = panneauIa(etat.resultat);
  $("#pan-sim").innerHTML = panneauSim(etat.resultat);
  $("#pan-alt").innerHTML = panneauAlt(etat.resultat);
  dessinerScores();
  if (!$("#pan-rapport").hidden) remplirRapport();
}

function lancerAnalyse() {
  const doc = documentPrincipal();
  if (!doc.tokens.length) {
    dire(t("Collez un texte ou déposez un fichier avant d’analyser."), true);
    return false;
  }
  const t0 = performance.now();
  etat.resultat = analyserDocument(doc, sourcesPretes(), { avis: etat.avis });
  etat.resultat.pistesNonVerifiees = etat.pistesNonVerifiees;
  etat.resultat.avertissementWeb = etat.avertissementWeb;
  dessinerResultats();
  const s = etat.resultat.scores;
  const ia = s.iaCourt
    ? t("indice {v} sur 1 (texte court, pas de pourcentage)", { v: indiceFr(s.iaIndice) })
    : s.ia == null ? t("non calculé") : pctFr(s.ia);
  dire(t("Analyse terminée en {ms} ms. Global {global}, similitudes {sim}, IA {ia}, textes altérés {alt}.", { ms: nb(Math.max(1, Math.round(performance.now() - t0))), global: pctFr(s.global), sim: pctFr(s.similitudes), ia, alt: pctFr(s.altere) }));
  return true;
}

function urlRecherche() {
  const valeur = $("#recherche-url").value.trim();
  try {
    const u = new URL(valeur);
    if (u.protocol === "https:" || u.hostname === "localhost" || u.hostname === "127.0.0.1") return u.href;
  } catch {
    /* adresse vide ou mal formée */
  }
  return "";
}

async function rechercheWeb() {
  if (etat.rechercheEnCours) return;
  if (!etat.resultat && !lancerAnalyse()) return;
  const fragments = (etat.resultat.requetes || []).map((r) => r.phrase).slice(0, 4);
  const etatWeb = $("#recherche-etat");
  if (!fragments.length) {
    etatWeb.textContent = t("Pas de fragment assez distinctif pour une recherche. L’analyse locale reste valable.");
    return;
  }
  const url = urlRecherche();
  if (!url) {
    etatWeb.textContent = t("Indiquez une adresse https du service (ou localhost pour un essai).");
    return;
  }
  etat.rechercheEnCours = true;
  $("#recherche-lancer").disabled = true;
  const retenues = [];
  const nonVerifiees = [];
  let avertissement = "";
  try {
    for (let i = 0; i < fragments.length; i++) {
      etatWeb.textContent = t("Fragment {i} sur {n} : recherche et lecture des pages…", { i: i + 1, n: fragments.length });
      const reponse = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fragments: [fragments[i]] }),
        signal: AbortSignal.timeout(20000),
      });
      const data = await reponse.json().catch(() => ({}));
      if (!reponse.ok) throw new Error(data.erreur || t("Le service a répondu {code}.", { code: reponse.status }));
      if (data.avertissement) avertissement = data.avertissement;
      const bloc = (data.resultats || []).find((r) => r.fragment === fragments[i]) || data.resultats?.[0];
      const classes = classerPages(fragments[i], bloc?.pages || []);
      retenues.push(...classes.retenues);
      nonVerifiees.push(...classes.nonVerifiees);
    }
  } catch (err) {
    const reseau = err?.name === "TypeError" || err?.name === "TimeoutError" || err?.name === "AbortError";
    etatWeb.textContent = reseau
      ? t("Le service n’a pas répondu. L’analyse locale n’a pas changé. Vérifiez l’adresse, ou le fait que ce service autorise cette page.")
      : `${t("Recherche interrompue. L’analyse locale n’a pas changé.")} ${err.message || ""}`;
    return;
  } finally {
    etat.rechercheEnCours = false;
    $("#recherche-lancer").disabled = false;
  }
  const vues = new Set();
  etat.sourcesWeb = [];
  for (const page of retenues) {
    if (vues.has(page.url)) continue;
    vues.add(page.url);
    const entete = `URL: ${page.url}\nTITRE: ${(page.titre || page.url).replace(/\n/g, " ")}\nTYPE: web\n`;
    etat.sourcesWeb.push(chargerTexte(page.titre || page.url, entete + page.texte));
  }
  const vuesEcartees = new Set();
  etat.pistesNonVerifiees = nonVerifiees.filter((p) => {
    if (p.url && vues.has(p.url)) return false;
    const cle = p.url || p.raison;
    if (vuesEcartees.has(cle)) return false;
    vuesEcartees.add(cle);
    return true;
  });
  etat.avertissementWeb = avertissement;
  lancerAnalyse();
  const n = etat.sourcesWeb.length;
  const ecartees = etat.pistesNonVerifiees.length;
  etatWeb.textContent = n
    ? `${tn(n, "{n} page retenue, parce que la phrase y figure.", "{n} pages retenues, parce que la phrase y figure.")} ${tn(ecartees, "{n} page lue sans la phrase, non comptée.", "{n} pages lues sans la phrase, non comptées.")}`
    : `${t("Aucune page ne contient les phrases cherchées.")} ${tn(ecartees, "{n} lecture écartée.", "{n} lectures écartées.")}`;
  dire(etatWeb.textContent);
  onglet("sim");
}

function cleSuggestion(s) {
  return `${s.categorie}|${s.original}|${s.proposition}`;
}

function preparerBrouillon() {
  const zone = $("#brouillon");
  if (!etat.brouillonSale) {
    const base = $("#texte").value;
    if (zone.value !== base) zone.value = base;
  }
  rafraichirSuggestions();
}

function rafraichirSuggestions() {
  etat.bloc = suggerer($("#brouillon").value);
  $("#suggestions").innerHTML = listeSuggestions(etat.bloc, etat.ignores);
}

function appliquer(id) {
  const s = etat.bloc?.suggestions.find((x) => x.id === id);
  if (!s) return;
  const zone = $("#brouillon");
  zone.value = appliquerSuggestion(zone.value, s);
  etat.brouillonSale = true;
  etat.ignores.clear();
  rafraichirSuggestions();
  dire(t("Suggestion appliquée au brouillon."));
}

function remplirRapport() {
  const zone = $("#rapport-corps");
  if (!etat.resultat) {
    zone.innerHTML = `<p class="vide">${t("Lancez d’abord une analyse. Le rapport reprendra aussi les suggestions de réécriture encore affichées.")}</p>`;
    return;
  }
  const suggestions = (etat.bloc?.suggestions || []).filter((s) => !etat.ignores.has(cleSuggestion(s)));
  zone.innerHTML = `<p class="meta">${t("Aperçu du fichier. Le téléchargement est un HTML complet, ouvrable sans cette page.")}</p><iframe class="apercu-rapport" title="${t("Aperçu du rapport")}" style="width:100%;min-height:480px;border:1px solid var(--filet);border-radius:12px;background:#fff"></iframe>`;
  zone.querySelector("iframe").srcdoc = genererRapport(etat.resultat, { suggestions });
}

function rapportHtml() {
  const suggestions = (etat.bloc?.suggestions || suggerer($("#brouillon").value).suggestions)
    .filter((s) => !etat.ignores.has(cleSuggestion(s)));
  return genererRapport(etat.resultat, { suggestions });
}

async function lireFichier(file) {
  const ouvert = await ouvrirFichier(file.name, await file.arrayBuffer());
  const ext = (file.name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
  const visible = [".txt", ".md", ".html", ".htm"].includes(ext) ? decoderTexte(await file.arrayBuffer()) : ouvert.doc.texte;
  return { ouvert, visible };
}

/** Message juste sous la zone de dépôt : sur téléphone, #statut est hors de l'écran. */
function infoFichier(message, etatInfo = "") {
  const zone = $("#fichier-info");
  zone.textContent = message;
  zone.dataset.etat = etatInfo;
}

async function chargerPrincipal(file) {
  dire(t("Lecture de {nom}…", { nom: file.name }));
  infoFichier(t("Lecture de {nom}…", { nom: file.name }), "chargement");
  // Laisse le navigateur afficher l'animation avant le calcul.
  await new Promise((r) => setTimeout(r, 30));
  try {
    const { ouvert, visible } = await lireFichier(file);
    $("#texte").value = visible;
    etat.nom = file.name;
    etat.pret = { doc: ouvert.doc, texte: visible };
    const n = mots(ouvert.doc.texte);
    majCompteur();
    if (!n) {
      const msg = t("{nom} est ouvert, mais aucun texte n’y a été trouvé. Collez le texte directement.", { nom: file.name });
      infoFichier(msg, "erreur");
      dire(msg, true);
      return;
    }
    infoFichier(`${file.name} · ${tn(n, "{n} mot", "{n} mots")}`, "ok");
    dire(t("{nom} est chargé. Le texte reste dans cette page.", { nom: file.name }));
  } catch (err) {
    const msg = messageFichier(err);
    infoFichier(msg, "erreur");
    dire(msg, true);
  }
}

async function chargerSource(id, file) {
  const s = etat.sources.find((x) => x.id === id);
  if (!s) return;
  dire(t("Lecture de {nom}…", { nom: file.name }));
  try {
    const { ouvert, visible } = await lireFichier(file);
    s.nom = file.name;
    s.texte = visible;
    s.pret = { ...ouvert, texte: visible };
    dessinerSources();
    dire(t("Source « {nom} » ajoutée.", { nom: file.name }));
  } catch (err) {
    dire(messageFichier(err), true);
  }
}

function theme(suivant) {
  const sombre = suivant === "dark" || (suivant == null && document.documentElement.dataset.theme !== "dark" && (localStorage.getItem(CLE_THEME) === "dark" || (suivant === undefined && matchMedia("(prefers-color-scheme: dark)").matches && !localStorage.getItem(CLE_THEME))));
  document.documentElement.dataset.theme = sombre ? "dark" : "light";
  $("#theme").textContent = sombre ? t("Thème clair") : t("Thème sombre");
  $("#theme").setAttribute("aria-pressed", sombre ? "true" : "false");
}

function basculerTheme() {
  const sombre = document.documentElement.dataset.theme !== "dark";
  localStorage.setItem(CLE_THEME, sombre ? "dark" : "light");
  theme(sombre ? "dark" : "light");
}

function pageAvancee() {
  return new URLSearchParams(location.search).get("avance") === "1";
}

function monterLlm() {
  const adresse = document.getElementById("recherche-adresse");
  if (adresse) adresse.hidden = !pageAvancee();
  if (!pageAvancee()) return false;
  const gabarit = document.getElementById("llm-gabarit");
  const pan = document.getElementById("pan-reecriture");
  if (!gabarit || !pan) return false;
  if (!document.getElementById("llm-fournisseur")) pan.appendChild(gabarit.content.cloneNode(true));
  return Boolean(document.getElementById("llm-fournisseur"));
}

function chargerCleLocale() {
  try {
    const garde = JSON.parse(localStorage.getItem(CLE_LLM) || "null");
    if (!garde) return;
    if (garde.fournisseur) $("#llm-fournisseur").value = garde.fournisseur;
    if (garde.base) $("#llm-base").value = garde.base;
    if (garde.modele) $("#llm-modele").value = garde.modele;
    if (garde.cle) {
      $("#llm-cle").value = garde.cle;
      $("#llm-memo").checked = true;
      $("#llm-etat").textContent = t("Une clé est déjà mémorisée sur cet appareil.");
    }
  } catch {
    localStorage.removeItem(CLE_LLM);
  }
}

function memoriserCle() {
  if (!$("#llm-memo").checked) {
    localStorage.removeItem(CLE_LLM);
    return;
  }
  localStorage.setItem(CLE_LLM, JSON.stringify({
    fournisseur: $("#llm-fournisseur").value,
    base: $("#llm-base").value.trim(),
    modele: $("#llm-modele").value.trim(),
    cle: $("#llm-cle").value,
  }));
}

function urlApi(valeur) {
  try {
    const x = new URL(valeur);
    if (x.protocol === "https:" || x.hostname === "localhost" || x.hostname === "127.0.0.1") return x.href.replace(/\/$/, "");
  } catch {
    /* adresse vide ou mal formée */
  }
  return "";
}

async function lancerLlm() {
  const consigne = $("#llm-consigne").value;
  const etatLlm = $("#llm-etat");
  if (REFUS_CONSIGNE.test(consigne)) {
    etatLlm.textContent = t("Cette consigne demande de contourner un détecteur. La réécriture sert à clarifier le style et à citer ses sources, pas à masquer un emprunt.");
    return;
  }
  const base = urlApi($("#llm-base").value.trim());
  const cle = $("#llm-cle").value.trim();
  const modele = $("#llm-modele").value.trim();
  const texte = $("#brouillon").value.trim();
  if (!base || !cle || !modele || !texte) {
    etatLlm.textContent = t("Il manque l’adresse https, le modèle, la clé ou le brouillon.");
    return;
  }
  memoriserCle();
  etatLlm.textContent = t("Envoi du brouillon au service indiqué…");
  $("#llm-lancer").disabled = true;
  try {
    const reponse = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cle}` },
      body: JSON.stringify({
        model: modele,
        temperature: 0.7,
        messages: [
          { role: "system", content: CONSIGNE },
          { role: "user", content: consigne.trim() ? `${consigne.trim()}\n\n${texte}` : texte },
        ],
      }),
      signal: AbortSignal.timeout(90000),
    });
    const data = await reponse.json().catch(() => ({}));
    if (!reponse.ok) throw new Error(data.error?.message || t("Le service a répondu {code}.", { code: reponse.status }));
    let sortie = data.choices?.[0]?.message?.content || "";
    const cloture = /^```[a-z]*\n([\s\S]*?)\n```$/i.exec(sortie.trim());
    if (cloture) sortie = cloture[1];
    sortie = sortie.trim();
    if (!sortie) throw new Error(t("Le service n’a pas renvoyé de texte."));
    etat.llmTexte = sortie;
    $("#llm-apercu").innerHTML = `<div class="apercu-llm"><h3>${t("Proposition du modèle")}</h3><p></p><div class="choix"><button type="button" data-action="adopter-llm">${t("Remplacer le brouillon")}</button></div></div>`;
    $("#llm-apercu p").textContent = sortie;
    etatLlm.textContent = t("Proposition reçue. Elle ne remplace le brouillon que si vous l’acceptez.");
  } catch (err) {
    const nom = err?.name || "";
    etatLlm.textContent = nom === "TypeError" || nom === "TimeoutError" || nom === "AbortError"
      ? t("L’appel n’a pas abouti. Le navigateur bloque souvent la requête (CORS), ou le délai est dépassé. Essayez un service qui accepte les pages web, ou un relais compatible que vous contrôlez.")
      : (err.message || t("Échec de l’appel."));
  } finally {
    $("#llm-lancer").disabled = false;
  }
}

function poserThemeInitial() {
  const garde = localStorage.getItem(CLE_THEME);
  if (garde) theme(garde);
  else if (matchMedia("(prefers-color-scheme: dark)").matches) theme("dark");
  else theme("light");
}

$("#theme").addEventListener("click", basculerTheme);
$("#analyser").addEventListener("click", async () => {
  if (!lancerAnalyse()) return;
  if ($("#tab-texte").getAttribute("aria-selected") === "true" && !$("#recherche-auto").checked) onglet("ia");
  if ($("#recherche-auto").checked) await rechercheWeb();
});
$("#recherche-lancer").addEventListener("click", () => rechercheWeb());
$("#exemple").addEventListener("click", () => {
  $("#texte").value = EXEMPLE_DOCUMENT;
  etat.nom = "rapport_test.txt";
  etat.pret = null;
  etat.avis = { ia: {}, similitudes: {} };
  etat.sources = [];
  etat.brouillonSale = false;
  ajouterSource(EXEMPLE_SOURCE_NOM, EXEMPLE_SOURCE, null);
  majCompteur();
  infoFichier(t("Exemple chargé : rapport de stage piégé et une source web."));
  dire(t("Exemple chargé. Lancez l’analyse pour voir les trois familles de signaux."));
});
$("#effacer").addEventListener("click", () => {
  $("#texte").value = "";
  etat.pret = null;
  etat.resultat = null;
  etat.avis = { ia: {}, similitudes: {} };
  etat.brouillonSale = false;
  $("#brouillon").value = "";
  infoFichier("");
  dessinerResultats();
  majCompteur();
  dire(t("Texte effacé."));
});
$("#ajouter-source").addEventListener("click", () => ajouterSource());
$("#texte").addEventListener("input", () => {
  if (etat.pret && etat.pret.texte !== $("#texte").value) etat.pret = null;
  etat.avis = { ia: {}, similitudes: {} };
  etat.sourcesWeb = [];
  etat.pistesNonVerifiees = [];
  etat.avertissementWeb = "";
  majCompteur();
});
$("#brouillon").addEventListener("input", () => {
  etat.brouillonSale = true;
});
$("#recharger-brouillon").addEventListener("click", () => {
  etat.brouillonSale = false;
  etat.ignores.clear();
  preparerBrouillon();
});
$("#actualiser-suggestions").addEventListener("click", rafraichirSuggestions);
$("#telecharger").addEventListener("click", () => {
  if (!etat.resultat) {
    dire(t("Lancez une analyse avant de télécharger le rapport."), true);
    return;
  }
  const blob = new Blob([rapportHtml()], { type: "text/html;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "rapport-analyse.html";
  a.click();
  URL.revokeObjectURL(a.href);
});
$("#imprimer").addEventListener("click", () => {
  if (!etat.resultat) {
    dire(t("Lancez une analyse avant d’imprimer."), true);
    return;
  }
  const frame = $("#impression");
  frame.srcdoc = rapportHtml();
  frame.onload = () => frame.contentWindow?.print();
});
const llmActif = monterLlm();
if (llmActif) {
  $("#llm-fournisseur").addEventListener("change", () => {
    const f = FOURNISSEURS[$("#llm-fournisseur").value];
    if (!f || $("#llm-fournisseur").value === "autre") return;
    $("#llm-base").value = f.base;
    $("#llm-modele").value = f.modele;
  });
  $("#llm-lancer").addEventListener("click", lancerLlm);
  $("#llm-oublier").addEventListener("click", () => {
    $("#llm-cle").value = "";
    $("#llm-memo").checked = false;
    localStorage.removeItem(CLE_LLM);
    $("#llm-etat").textContent = t("Clé effacée de cet appareil.");
  });
  $("#llm-memo").addEventListener("change", memoriserCle);
  chargerCleLocale();
}

const onglets = $(".onglets");
onglets.addEventListener("click", (ev) => {
  const tab = ev.target.closest("[role=tab]");
  if (tab) onglet(tab.id.replace("tab-", ""));
});
onglets.addEventListener("keydown", (ev) => {
  const tabs = [...onglets.querySelectorAll("[role=tab]")];
  const i = tabs.indexOf(document.activeElement);
  if (i < 0) return;
  if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft" && ev.key !== "Home" && ev.key !== "End") return;
  ev.preventDefault();
  const suivant = ev.key === "Home" ? 0 : ev.key === "End" ? tabs.length - 1 : (i + (ev.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
  tabs[suivant].focus();
  onglet(tabs[suivant].id.replace("tab-", ""));
});

document.body.addEventListener("click", (ev) => {
  const lien = ev.target.closest("a.s");
  if (lien?.hash?.startsWith("#cmp-")) {
    ev.preventDefault();
    onglet("sim");
    document.querySelector(lien.hash)?.scrollIntoView({ block: "start" });
    return;
  }
  const btn = ev.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === "retirer-source") {
    etat.sources = etat.sources.filter((s) => String(s.id) !== btn.dataset.id);
    dessinerSources();
  } else if (action === "verdict") {
    etat.avis.ia[btn.dataset.id] = { verdict: btn.dataset.verdict };
    lancerAnalyse();
    onglet("ia");
  } else if (action === "confirmer-ref" || action === "rejeter-ref") {
    const cand = etat.resultat?.reformulationsAVerifier.find((c) => c.id === btn.dataset.id);
    if (!cand) return;
    etat.avis.similitudes[cand.id] = {
      verdict: action === "confirmer-ref" ? "reformulation" : "non",
      source: cand.sourceNom,
    };
    lancerAnalyse();
    onglet("sim");
    document.getElementById(`cand-${cand.id}`)?.scrollIntoView({ block: "center" });
  } else if (action === "appliquer") {
    appliquer(btn.dataset.id);
  } else if (action === "ignorer") {
    const s = etat.bloc?.suggestions.find((x) => x.id === btn.dataset.id);
    if (s) etat.ignores.add(cleSuggestion(s));
    rafraichirSuggestions();
  } else if (action === "adopter-llm" && etat.llmTexte) {
    $("#brouillon").value = etat.llmTexte;
    etat.brouillonSale = true;
    etat.ignores.clear();
    rafraichirSuggestions();
    dire(t("Brouillon remplacé par la proposition du modèle."));
  }
});

$("#sources").addEventListener("input", (ev) => {
  const art = ev.target.closest("[data-source]");
  if (!art) return;
  const s = etat.sources.find((x) => String(x.id) === art.dataset.source);
  if (!s) return;
  if (ev.target.classList.contains("source-nom")) s.nom = ev.target.value;
  if (ev.target.classList.contains("source-texte")) {
    s.texte = ev.target.value;
    if (s.pret && s.pret.texte !== s.texte) s.pret = null;
  }
});
$("#sources").addEventListener("change", (ev) => {
  if (!ev.target.classList.contains("source-fichier") || !ev.target.files?.[0]) return;
  const art = ev.target.closest("[data-source]");
  chargerSource(Number(art.dataset.source), ev.target.files[0]);
});

$("#fichier").addEventListener("change", () => {
  const champ = $("#fichier");
  const file = champ.files?.[0];
  if (!file) return;
  chargerPrincipal(file).finally(() => {
    // Sans cette remise à zéro, choisir à nouveau le même fichier ne fait rien.
    champ.value = "";
  });
});
// Un fichier lâché sur la zone de texte est lu comme sur la zone de dépôt ;
// ailleurs dans la page, le navigateur ne doit pas l'ouvrir à la place de l'outil.
const zoneTexte = $("#texte");
zoneTexte.addEventListener("dragover", (ev) => {
  if ([...(ev.dataTransfer?.types || [])].includes("Files")) ev.preventDefault();
});
zoneTexte.addEventListener("drop", (ev) => {
  const f = ev.dataTransfer?.files?.[0];
  if (!f) return;
  ev.preventDefault();
  chargerPrincipal(f);
});
window.addEventListener("dragover", (ev) => {
  if ([...(ev.dataTransfer?.types || [])].includes("Files")) ev.preventDefault();
});
window.addEventListener("drop", (ev) => {
  if (ev.dataTransfer?.files?.length) ev.preventDefault();
});
const depot = $("#depot");
["dragenter", "dragover"].forEach((nom) => depot.addEventListener(nom, (ev) => {
  ev.preventDefault();
  depot.classList.add("survol");
}));
["dragleave", "drop"].forEach((nom) => depot.addEventListener(nom, (ev) => {
  ev.preventDefault();
  depot.classList.remove("survol");
}));
depot.addEventListener("drop", (ev) => {
  const fichiers = [...(ev.dataTransfer?.files || [])];
  if (!fichiers.length) return;
  chargerPrincipal(fichiers[0]);
  for (const fichier of fichiers.slice(1)) {
    ajouterSource(fichier.name, "", null);
    const id = etat.sources.at(-1).id;
    chargerSource(id, fichier);
  }
});

function chargerRechercheLocale() {
  const zone = $("#recherche-url");
  zone.value = RECHERCHE_URL_DEFAUT;
  try {
    const garde = JSON.parse(localStorage.getItem("detecteur.recherche") || "null");
    if (!garde) return;
    if (pageAvancee() && garde.url) zone.value = garde.url;
    $("#recherche-auto").checked = Boolean(garde.auto);
  } catch {
    localStorage.removeItem("detecteur.recherche");
  }
}
function memoriserRecherche() {
  let url = RECHERCHE_URL_DEFAUT;
  try {
    const garde = JSON.parse(localStorage.getItem("detecteur.recherche") || "null");
    if (garde?.url) url = garde.url;
  } catch {
    /* garde illisible : on repart de l’adresse par défaut */
  }
  if (pageAvancee()) url = $("#recherche-url").value.trim() || RECHERCHE_URL_DEFAUT;
  localStorage.setItem("detecteur.recherche", JSON.stringify({
    url,
    auto: $("#recherche-auto").checked,
  }));
}
$("#recherche-url").addEventListener("change", memoriserRecherche);
$("#recherche-auto").addEventListener("change", memoriserRecherche);

poserThemeInitial();
chargerRechercheLocale();
dessinerSources();
dessinerResultats();
majCompteur();
$("#pan-ia").innerHTML = panneauIa(null);
$("#pan-sim").innerHTML = panneauSim(null);
$("#pan-alt").innerHTML = panneauAlt(null);
window.__outilDemarre?.();
