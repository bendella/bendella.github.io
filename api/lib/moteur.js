/**
 * Recherche web d'un fragment, puis lecture du texte des pages.
 * Une page n'est marquée retenue que si la phrase y figure vraiment.
 */
import { extraireTexteHtml, fragmentPresent, decoderEntites } from "./extraire.js";
import { urlPublique, urlPubliqueResolue } from "./urls.js";

export const LIMITES = {
  maxFragments: 4,
  maxPages: 3,
  timeoutMs: 5000,
  maxBody: 700_000,
  maxTexte: 50_000,
  delaiTotalMs: 8000,
  maxRequetes: 12,
  fenetreMs: 10 * 60 * 1000,
};

const UA = "bendella-detecteur/1.0 (+https://bendella.github.io/detecteur/)";
const seaux = new Map();

export function autoriser(ip, maintenant = Date.now(), limites = LIMITES) {
  const cle = ip || "inconnu";
  const e = seaux.get(cle);
  if (!e || maintenant - e.debut > limites.fenetreMs) {
    seaux.set(cle, { debut: maintenant, n: 1 });
    return true;
  }
  if (e.n >= limites.maxRequetes) return false;
  e.n += 1;
  return true;
}

export function reinitialiserLimite() {
  seaux.clear();
}

export function choisirFournisseur(env = {}) {
  if (env.TAVILY_API_KEY) return "tavily";
  if (env.SERPER_API_KEY) return "serper";
  if (env.BRAVE_API_KEY) return "brave";
  return "duckduckgo";
}

export function liensDuckDuckGo(html) {
  const out = [];
  const vus = new Set();
  const re = /<a\b[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of String(html || "").matchAll(re)) {
    let href = decoderEntites(m[1]);
    const uddg = /[?&]uddg=([^&]+)/.exec(href);
    if (uddg) {
      try {
        href = decodeURIComponent(uddg[1]);
      } catch {
        continue;
      }
    }
    if (href.startsWith("//")) href = `https:${href}`;
    let hote = "";
    try { hote = new URL(href).hostname; } catch { continue; }
    if (hote === "duckduckgo.com" || hote.endsWith(".duckduckgo.com")) continue;
    if (!urlPublique(href) || vus.has(href)) continue;
    vus.add(href);
    const titre = extraireTexteHtml(m[2], 300);
    out.push({ url: href, titre });
  }
  return out;
}

function signalOu(parent, ms) {
  const local = AbortSignal.timeout(ms);
  if (!parent) return local;
  return AbortSignal.any([parent, local]);
}

async function lireBorne(response, maxOctets) {
  if (!response.body?.getReader) {
    const buf = new Uint8Array(await response.arrayBuffer());
    return new TextDecoder("utf-8", { fatal: false }).decode(buf.subarray(0, maxOctets));
  }
  const reader = response.body.getReader();
  const morceaux = [];
  let total = 0;
  while (total < maxOctets) {
    const { done, value } = await reader.read();
    if (done) break;
    morceaux.push(value);
    total += value.length;
  }
  try {
    await reader.cancel();
  } catch {
    /* flux déjà clos */
  }
  const taille = Math.min(total, maxOctets);
  const buf = new Uint8Array(taille);
  let o = 0;
  for (const c of morceaux) {
    const n = Math.min(c.length, taille - o);
    if (n <= 0) break;
    buf.set(c.subarray(0, n), o);
    o += n;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(buf);
}

async function suivre(url, fetchImpl, verifier, signal, sauts = 0) {
  if (sauts > 3) throw new Error("trop de redirections");
  if (!(await verifier(url))) throw new Error("adresse refusée");
  const res = await fetchImpl(url, {
    redirect: "manual",
    signal,
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1" },
  });
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get("location");
    if (!loc) throw new Error("redirection sans cible");
    return suivre(new URL(loc, url).href, fetchImpl, verifier, signal, sauts + 1);
  }
  return res;
}

async function chercherLiens(fragment, fournisseur, env, fetchImpl, signal) {
  const q = `"${fragment}"`;
  if (fournisseur === "tavily") {
    const res = await fetchImpl("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": UA },
      body: JSON.stringify({ api_key: env.TAVILY_API_KEY, query: q, max_results: LIMITES.maxPages, search_depth: "basic" }),
      signal,
    });
    if (!res.ok) throw new Error(res.status === 401 ? "La clé Tavily a été refusée." : `Tavily a répondu ${res.status}.`);
    const data = await res.json();
    return (data.results || []).map((r) => ({ url: r.url, titre: r.title || "" })).filter((r) => urlPublique(r.url));
  }
  if (fournisseur === "serper") {
    const res = await fetchImpl("https://google.serper.dev/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-KEY": env.SERPER_API_KEY, "User-Agent": UA },
      body: JSON.stringify({ q, num: LIMITES.maxPages }),
      signal,
    });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? "La clé Serper a été refusée." : `Serper a répondu ${res.status}.`);
    const data = await res.json();
    return (data.organic || []).map((r) => ({ url: r.link, titre: r.title || "" })).filter((r) => urlPublique(r.url));
  }
  if (fournisseur === "brave") {
    const u = new URL("https://api.search.brave.com/res/v1/web/search");
    u.searchParams.set("q", q);
    u.searchParams.set("count", String(LIMITES.maxPages));
    const res = await fetchImpl(u, {
      headers: { Accept: "application/json", "X-Subscription-Token": env.BRAVE_API_KEY, "User-Agent": UA },
      signal,
    });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 422 ? "La clé Brave a été refusée." : `Brave a répondu ${res.status}.`);
    const data = await res.json();
    return (data.web?.results || []).map((r) => ({ url: r.url, titre: r.title || "" })).filter((r) => urlPublique(r.url));
  }
  const u = new URL("https://html.duckduckgo.com/html/");
  u.searchParams.set("q", q);
  const res = await fetchImpl(u, { headers: { "User-Agent": UA, Accept: "text/html" }, signal });
  if (!res.ok) throw new Error(`DuckDuckGo a répondu ${res.status}.`);
  const html = await lireBorne(res, 400_000);
  return liensDuckDuckGo(html);
}

async function lirePage(lien, fetchImpl, verifier, signal) {
  const page = { url: lien.url, titre: lien.titre || "", texte: "", fragmentTrouve: false, erreur: null };
  try {
    const res = await suivre(lien.url, fetchImpl, verifier, signal);
    if (!res.ok) {
      page.erreur = `page ${res.status}`;
      return page;
    }
    const type = (res.headers.get("content-type") || "").toLowerCase();
    if (type && !type.includes("html") && !type.includes("text/plain") && !type.includes("xml")) {
      page.erreur = "format non textuel";
      return page;
    }
    const brut = await lireBorne(res, LIMITES.maxBody);
    page.texte = type.includes("plain") ? brut.slice(0, LIMITES.maxTexte) : extraireTexteHtml(brut, LIMITES.maxTexte);
    const titre = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(brut);
    if (titre && !page.titre) page.titre = extraireTexteHtml(titre[1], 200);
  } catch (err) {
    page.erreur = err.name === "TimeoutError" || err.name === "AbortError" ? "délai dépassé" : "lecture impossible";
  }
  return page;
}

export function validerFragments(fragments) {
  if (!Array.isArray(fragments) || !fragments.length) return "Indiquez au moins un fragment.";
  if (fragments.length > LIMITES.maxFragments) return `Au plus ${LIMITES.maxFragments} fragments par requête.`;
  for (const f of fragments) {
    if (typeof f !== "string" || f.trim().length < 20 || f.length > 400) return "Chaque fragment doit faire entre 20 et 400 caractères.";
    const mots = f.trim().split(/\s+/).length;
    if (mots < 8 || mots > 40) return "Chaque fragment doit compter entre 8 et 40 mots.";
  }
  return "";
}

export async function executerRecherche({ fragments, env = {}, fetchImpl = fetch, verifierUrl = urlPubliqueResolue, ip = "", maintenant = Date.now() }) {
  const erreur = validerFragments(fragments);
  if (erreur) return { statut: 400, corps: { erreur } };
  if (!autoriser(ip, maintenant)) return { statut: 429, corps: { erreur: "Trop de recherches depuis cette adresse. Réessayez dans quelques minutes." } };
  const fournisseur = choisirFournisseur(env);
  const delai = AbortSignal.timeout(LIMITES.delaiTotalMs);
  const resultats = [];
  let erreurGlobale = "";
  for (const fragment of fragments.map((f) => f.trim())) {
    let liens = [];
    try {
      liens = (await chercherLiens(fragment, fournisseur, env, fetchImpl, delai)).slice(0, LIMITES.maxPages);
    } catch (err) {
      erreurGlobale = err.message || "recherche impossible";
      resultats.push({ fragment, pages: [] });
      continue;
    }
    const pages = await Promise.all(liens.map((lien) => lirePage(lien, fetchImpl, verifierUrl, signalOu(delai, LIMITES.timeoutMs))));
    for (const page of pages) page.fragmentTrouve = Boolean(page.texte) && fragmentPresent(fragment, page.texte);
    resultats.push({ fragment, pages });
  }
  const secours = fournisseur === "duckduckgo";
  return {
    statut: 200,
    corps: {
      fournisseur,
      secours,
      avertissement: secours
        ? "Recherche sans clé, au mieux : DuckDuckGo peut renvoyer peu de liens, ou aucun. Une page n’est retenue que si la phrase figure dans le texte lu."
        : "Une page n’est retenue que si la phrase cherchée figure dans le texte lu. Un lien seul ne prouve rien.",
      resultats,
      erreur: erreurGlobale || null,
    },
  };
}
