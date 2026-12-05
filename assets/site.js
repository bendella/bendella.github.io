/* En-tête, cookies et publicité. L'outil (detecteur/app.js) garde la main sur #theme. */
(function () {
  const CLE_COOKIES = "alinea.cookies";
  const CLE_THEME = "detecteur.theme";

  // Pages traduites : /assets/i18n/<langue>.js remplit window.TRADUCTIONS.
  function T(s) {
    const d = window.TRADUCTIONS || {};
    return Object.prototype.hasOwnProperty.call(d, s) ? d[s] : s;
  }
  const LANGUE = String(document.documentElement.lang || "fr").slice(0, 2).toLowerCase();
  const PREFIXE = LANGUE === "fr" ? "" : "/" + LANGUE;

  function lire(cle) {
    try { return localStorage.getItem(cle); } catch (e) { return null; }
  }
  function ecrire(cle, valeur) {
    try { localStorage.setItem(cle, valeur); } catch (e) { /* navigation privée */ }
  }
  function ech(valeur) {
    return String(valeur ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }
  function site() {
    return window.SITE || {};
  }
  function pub() {
    return site().publicite || {};
  }
  function clientId() {
    return String(pub().adsense?.client || "").trim();
  }
  function clientPret() {
    return /^ca-pub-\d{16}$/.test(clientId());
  }
  function slotPret(id) {
    const s = String(id || "").trim();
    if (!s || /x/i.test(s) || /^0+$/.test(s)) return "";
    return /^\d{6,}$/.test(s) ? s : "";
  }
  function echeanceConsentement() {
    const fin = new Date();
    fin.setMonth(fin.getMonth() + 6);
    return fin.getTime();
  }
  function oublierConsentement() {
    try { localStorage.removeItem(CLE_COOKIES); } catch (e) { /* navigation privée */ }
  }
  function consentement() {
    const brut = lire(CLE_COOKIES);
    if (!brut) return "";
    let obj;
    try { obj = JSON.parse(brut); } catch (e) { obj = null; }
    if (!obj || (obj.choix !== "accepte" && obj.choix !== "refuse") || typeof obj.exp !== "number" || obj.exp <= Date.now()) {
      oublierConsentement();
      return "";
    }
    return obj.choix;
  }
  function ecrireConsentement(choix) {
    ecrire(CLE_COOKIES, JSON.stringify({ choix, exp: echeanceConsentement() }));
  }
  function annoncesNonPersonnalisees() {
    const file = (window.adsbygoogle = window.adsbygoogle || []);
    file.requestNonPersonalizedAds = 1;
  }
  function urlSure(valeur) {
    const s = String(valeur || "").trim();
    if (!s) return "";
    try {
      if (s.startsWith("/")) return new URL(s, location.origin).href;
      const x = new URL(s);
      if (x.protocol === "https:" || x.protocol === "http:" || x.protocol === "mailto:") return x.href;
    } catch (e) { /* adresse inutilisable */ }
    return "";
  }
  function lienPage(nom) {
    return new URL(PREFIXE + "/" + String(nom).replace(/^\//, ""), location.origin).pathname;
  }

  function appliquerMarque() {
    const nom = site().marque || "Alinéa";
    document.querySelectorAll(".js-marque").forEach((el) => { el.textContent = nom; });
    document.querySelectorAll(".js-baseline").forEach((el) => {
      if (site().baseline) el.textContent = T(site().baseline);
    });
    const brut = site().email;
    const email = brut && typeof brut === "object" ? `${brut.nom}@${brut.domaine}` : brut;
    if (email) {
      document.querySelectorAll(".js-email").forEach((el) => {
        el.textContent = email;
        if (el.tagName === "A") el.href = "mailto:" + email;
      });
      document.querySelectorAll(".js-email-lien").forEach((el) => { el.href = "mailto:" + email; });
    }
    const cndp = String(site().cndp || "").trim();
    document.querySelectorAll(".js-cndp").forEach((el) => {
      el.hidden = !cndp;
      el.textContent = cndp ? T("Déclaration CNDP n° : ") + cndp : "";
    });
    document.querySelectorAll("title[data-suffix]").forEach((el) => {
      document.title = nom + (el.getAttribute("data-suffix") || "");
    });
    document.querySelectorAll("meta[data-suffix]").forEach((el) => {
      const attr = el.getAttribute("data-suffix-attr") || "content";
      el.setAttribute(attr, nom + el.getAttribute("data-suffix"));
    });
    const siteName = document.querySelector('meta[property="og:site_name"]');
    if (siteName) siteName.setAttribute("content", nom);
  }

  function themeActuel() {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  }
  function peindreTheme(mode) {
    document.documentElement.dataset.theme = mode === "dark" ? "dark" : "light";
    if (document.body.dataset.themeApp === "1") return;
    const btn = document.getElementById("theme");
    if (!btn) return;
    const sombre = mode === "dark";
    btn.textContent = sombre ? T("Thème clair") : T("Thème sombre");
    btn.setAttribute("aria-pressed", sombre ? "true" : "false");
  }
  function brancherTheme() {
    if (document.body.dataset.themeApp === "1") return;
    peindreTheme(themeActuel());
    const btn = document.getElementById("theme");
    if (!btn) return;
    btn.addEventListener("click", () => {
      const sombre = themeActuel() !== "dark";
      ecrire(CLE_THEME, sombre ? "dark" : "light");
      peindreTheme(sombre ? "dark" : "light");
    });
    const media = matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener?.("change", (ev) => {
      if (lire(CLE_THEME)) return;
      peindreTheme(ev.matches ? "dark" : "light");
    });
  }

  function htmlMaison() {
    const m = pub().maison || {};
    if (m.actif === false) {
      return `<div class="pub-statique"><p class="pub-etiquette">${T("Publicité")}</p><p class="pub-texte">${T("Emplacement disponible.")}</p></div>`;
    }
    const href = urlSure(m.url && m.url.startsWith("/") ? PREFIXE + m.url : m.url);
    const corps = `<p class="pub-etiquette">${T("Publicité")}</p><p class="pub-titre">${ech(T(m.titre || "Publicité"))}</p><p class="pub-texte">${ech(T(m.texte || ""))}</p>${href ? `<p class="pub-suite">${ech(T(m.libelle || "En savoir plus"))}</p>` : ""}`;
    if (!href) return `<div class="pub-maison pub-statique">${corps}</div>`;
    const externe = href.startsWith("http");
    const rel = externe ? ' rel="sponsored noopener noreferrer"' : "";
    return `<a class="pub-maison pub-statique" href="${ech(href)}"${rel}>${corps}</a>`;
  }

  function cadre(el) {
    el.innerHTML = `<div class="pub-cadre">${htmlMaison()}<div class="pub-cible" hidden></div></div>`;
  }

  function revenirMaison(el) {
    if (el.dataset.etat === "rempli") return;
    el.dataset.etat = "maison";
    el.classList.remove("pub-rempli");
    const cible = el.querySelector(".pub-cible");
    const statique = el.querySelector(".pub-statique");
    if (cible) {
      cible.hidden = true;
      cible.replaceChildren();
    }
    if (statique) statique.hidden = false;
  }

  function doitChargerScript() {
    if (consentement() !== "accepte" || !clientPret()) return false;
    if (pub().adsense?.auto) return true;
    return document.querySelector("[data-pub][data-essai='1']") != null;
  }

  function chargerScript() {
    if (!doitChargerScript()) return Promise.resolve(false);
    annoncesNonPersonnalisees();
    const deja = document.querySelector("script[data-adsense-auto]");
    if (deja) {
      return new Promise((resolve) => {
        if (deja.dataset.charge === "1") resolve(true);
        else deja.addEventListener("load", () => resolve(true), { once: true });
      });
    }
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.async = true;
      s.dataset.adsenseAuto = "1";
      s.crossOrigin = "anonymous";
      s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(clientId());
      s.onload = () => { s.dataset.charge = "1"; resolve(true); };
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  function essayerAnnonce(el) {
    const nom = el.dataset.pub || "";
    const slot = slotPret(pub().adsense?.emplacements?.[nom]);
    if (!slot || consentement() !== "accepte" || !clientPret()) return;
    if (el.dataset.essai === "1") return;
    annoncesNonPersonnalisees();
    el.dataset.essai = "1";
    const cible = el.querySelector(".pub-cible");
    const statique = el.querySelector(".pub-statique");
    if (!cible) return;
    const ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.setAttribute("data-ad-client", clientId());
    ins.setAttribute("data-ad-slot", slot);
    ins.setAttribute("data-ad-format", "auto");
    ins.setAttribute("data-full-width-responsive", "true");
    cible.replaceChildren(ins);
    cible.hidden = false;
    if (statique) statique.hidden = true;
    const obs = new MutationObserver(() => {
      const st = ins.getAttribute("data-ad-status");
      if (st === "filled") {
        el.dataset.etat = "rempli";
        el.classList.add("pub-rempli");
        obs.disconnect();
      } else if (st === "unfilled") {
        obs.disconnect();
        revenirMaison(el);
      }
    });
    obs.observe(ins, { attributes: true, attributeFilter: ["data-ad-status"] });
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (e) {
      revenirMaison(el);
      return;
    }
    window.setTimeout(() => {
      if (ins.getAttribute("data-ad-status") !== "filled") revenirMaison(el);
    }, 8000);
  }

  function monterPublicite() {
    document.querySelectorAll("[data-pub]").forEach((el) => {
      if (el.dataset.etat === "rempli") return;
      cadre(el);
      essayerAnnonce(el);
    });
    if (consentement() === "accepte") chargerScript();
  }

  function fermerBandeau() {
    document.querySelector(".cookies")?.remove();
    document.body.classList.remove("avec-cookies");
  }
  function ouvrirBandeau() {
    if (document.querySelector(".cookies")) return;
    const nom = ech(site().marque || "Alinéa");
    const barre = document.createElement("div");
    barre.className = "cookies";
    barre.setAttribute("role", "region");
    barre.setAttribute("aria-label", T("Choix des cookies"));
    barre.innerHTML = `<p><strong>${nom}</strong> ${ech(T("peut afficher des annonces Google non personnalisées, seulement si vous acceptez. Le choix est gardé six mois au plus. Refuser laisse l’encart maison, sans script publicitaire."))} <a href="${ech(lienPage("confidentialite.html"))}">${ech(T("Politique de confidentialité"))}</a>.</p><div class="cookies-actions"><button type="button" data-cookies="refuse">${ech(T("Refuser"))}</button><button type="button" data-cookies="accepte">${ech(T("Accepter"))}</button></div>`;
    const entete = document.querySelector(".masthead");
    if (entete) entete.after(barre);
    else document.body.prepend(barre);
    document.body.classList.add("avec-cookies");
    barre.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-cookies]");
      if (!btn) return;
      choisir(btn.dataset.cookies);
    });
  }
  function choisir(valeur) {
    if (valeur !== "accepte" && valeur !== "refuse") return;
    const avant = consentement();
    ecrireConsentement(valeur);
    if (avant && avant !== valeur) {
      location.reload();
      return;
    }
    fermerBandeau();
    if (valeur === "accepte") monterPublicite();
  }

  // Sur téléphone, les liens du menu se replient derrière un bouton « Menu ».
  function brancherMenu() {
    const bloc = document.querySelector(".masthead-int");
    const nav = bloc?.querySelector("nav");
    if (!bloc || !nav || bloc.querySelector(".menu-bouton")) return;
    if (!nav.id) nav.id = "nav-principale";
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "secondaire menu-bouton";
    bouton.setAttribute("aria-controls", nav.id);
    const regler = (ouvert) => {
      bloc.classList.toggle("menu-ouvert", ouvert);
      bouton.setAttribute("aria-expanded", String(ouvert));
      bouton.textContent = ouvert ? T("Fermer") : T("Menu");
    };
    regler(false);
    bloc.appendChild(bouton);
    bouton.addEventListener("click", () => regler(!bloc.classList.contains("menu-ouvert")));
    nav.addEventListener("click", (ev) => {
      if (ev.target.closest("a")) regler(false);
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && bloc.classList.contains("menu-ouvert")) {
        regler(false);
        bouton.focus();
      }
    });
  }

  function demarrer() {
    appliquerMarque();
    brancherMenu();
    brancherTheme();
    monterPublicite();
    if (!consentement()) ouvrirBandeau();
    document.querySelectorAll("[data-cookies-ouvrir]").forEach((btn) => {
      btn.addEventListener("click", () => {
        fermerBandeau();
        ouvrirBandeau();
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
