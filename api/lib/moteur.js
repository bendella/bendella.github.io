/**
 * Recherche web d'un fragment, puis lecture du texte des pages.
 * Une page n'est marquée retenue que si la phrase y figure vraiment.
 */
import { extraireTexteHtml, fragmentPresent, decoderEntites } from "./extraire.js";
import { extraireTextePdf } from "./pdf.js";
import { urlPublique, urlPubliqueResolue } from "./urls.js";

export const LIMITES = {
  maxFragments: 4,
  maxPages: 3,
  timeoutMs: 6000,
  maxBody: 700_000,
  maxTexte: 50_000,
  delaiTotalMs: 9000,
  maxRequetes: 12,
  fenetreMs: 10 * 60 * 1000,
};

const UA = "bendella-detecteur/1.0 (+https://detecteuriaplagiat.com/detecteur/)";
const UA_PAGE = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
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

export function nettoyerContenuFourni(brut) {
  if (!brut || typeof brut !== "string") return "";
  const s = brut.trim();
  if (!s) return "";
  if (/<(html|body|article|p|div|br|span)\b/i.test(s)) return extraireTexteHtml(s, LIMITES.maxTexte);
  return s.length > LIMITES.maxTexte ? s.slice(0, LIMITES.maxTexte) : s;
}

function meilleurTexte(fragment, ...candidats) {
  for (const t of candidats) if (t && fragmentPresent(fragment, t)) return t;
  return candidats.filter(Boolean).sort((a, b) => b.length - a.length)[0] || "";
}

function messageLecture(err) {
  const nom = err?.name || "";
  const cause = err?.cause?.name || err?.cause?.code || "";
  if (nom === "TimeoutError" || nom === "AbortError" || cause === "AbortError" || cause === "TimeoutError") return "délai dépassé";
  if (cause === "ENOTFOUND" || cause === "EAI_AGAIN") return "hôte introuvable";
  if (cause === "ECONNRESET" || cause === "ECONNREFUSED" || cause === "ECONNABORTED") return "connexion refusée";
  if (String(err?.message || "").includes("adresse refusée")) return "adresse refusée";
  return "lecture impossible";
}

async function chercherTavily(fragment, env, fetchImpl, signal) {
  const res = await fetchImpl("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({
      api_key: env.TAVILY_API_KEY,
      query: `"${fragment}"`,
      max_results: LIMITES.maxPages,
      search_depth: "basic",
      include_raw_content: true,
      include_answer: false,
    }),
    signal,
  });
  if (!res.ok) throw new Error(res.status === 401 ? "La clé Tavily a été refusée." : `Tavily a répondu ${res.status}.`);
  const data = await res.json();
  return (data.results || [])
    .map((r) => ({
      url: r.url,
      titre: r.title || "",
      texte: nettoyerContenuFourni(r.raw_content),
      origineTexte: r.raw_content ? "tavily" : "",
    }))
    .filter((r) => urlPublique(r.url))
    .slice(0, LIMITES.maxPages);
}

async function extraireTavily(urls, env, fetchImpl, signal) {
  if (!urls.length) return [];
  const res = await fetchImpl("https://api.tavily.com/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({ api_key: env.TAVILY_API_KEY, urls }),
    signal,
  });
  if (!res.ok) throw new Error(res.status === 401 ? "La clé Tavily a été refusée." : `Tavily extract a répondu ${res.status}.`);
  const data = await res.json();
  return (data.results || []).map((r) => ({ url: r.url, texte: nettoyerContenuFourni(r.raw_content) }));
}

async function chercherLiens(fragment, fournisseur, env, fetchImpl, signal) {
  const q = `"${fragment}"`;
  if (fournisseur === "tavily") return chercherTavily(fragment, env, fetchImpl, signal);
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
  const html = new TextDecoder("utf-8", { fatal: false }).decode(await lireOctets(res, 400_000));
  return liensDuckDuckGo(html);
}

async function lireOctets(response, maxOctets) {
  if (!response.body?.getReader) {
    const buf = new Uint8Array(await response.arrayBuffer());
    return buf.subarray(0, maxOctets);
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
  return buf;
}

function estPdf(octets, type, url) {
  if (type.includes("pdf")) return true;
  const chemin = String(url || "").split("?")[0].toLowerCase();
  if (chemin.endsWith(".pdf")) return true;
  return octets.length >= 5 && Buffer.from(octets.subarray(0, 5)).toString("latin1") === "%PDF-";
}

const MAX_REDIRECTIONS = 5;

async function lirePage(lien, fetchImpl, verifier, signal) {
  const page = { url: lien.url, titre: lien.titre || "", texte: "", fragmentTrouve: false, erreur: null, origineTexte: "" };
  try {
    // Chaque redirection est vérifiée avant d'être suivie : aucune requête ne part vers une adresse interne.
    let finale = lien.url;
    let res;
    for (let saut = 0; ; saut++) {
      if (!(await verifier(finale))) {
        page.erreur = "adresse refusée";
        return page;
      }
      res = await fetchImpl(finale, {
        redirect: "manual",
        signal,
        headers: {
          "User-Agent": UA_PAGE,
          Accept: "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8",
          "Accept-Language": "fr,en;q=0.8",
        },
      });
      const cible = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (!cible) break;
      if (saut >= MAX_REDIRECTIONS) {
        page.erreur = "trop de redirections";
        return page;
      }
      try {
        finale = new URL(cible, finale).href;
      } catch {
        page.erreur = "redirection illisible";
        return page;
      }
    }
    if (!res.ok) {
      page.erreur = `page ${res.status}`;
      return page;
    }
    const type = (res.headers.get("content-type") || "").toLowerCase();
    const octets = await lireOctets(res, LIMITES.maxBody);
    if (estPdf(octets, type, finale)) {
      page.texte = extraireTextePdf(octets).slice(0, LIMITES.maxTexte);
      page.origineTexte = "pdf";
      if (!page.texte) page.erreur = "pdf sans texte lisible";
      return page;
    }
    if (type && !type.includes("html") && !type.includes("text") && !type.includes("xml")) {
      page.erreur = "format non textuel";
      return page;
    }
    const brut = new TextDecoder("utf-8", { fatal: false }).decode(octets);
    page.texte = type.includes("plain") ? brut.slice(0, LIMITES.maxTexte) : extraireTexteHtml(brut, LIMITES.maxTexte);
    page.origineTexte = "http";
    const titre = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(brut);
    if (titre && !page.titre) page.titre = extraireTexteHtml(titre[1], 200);
    if (!page.texte) page.erreur = "page vide";
  } catch (err) {
    page.erreur = messageLecture(err);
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
    if (fournisseur === "tavily") {
      const manquants = liens.filter((l) => !fragmentPresent(fragment, l.texte));
      if (manquants.length) {
        try {
          const extraits = await extraireTavily(manquants.map((l) => l.url), env, fetchImpl, delai);
          const parUrl = new Map(extraits.filter((e) => e.url).map((e) => [e.url, e.texte]));
          for (const lien of liens) {
            const ajoute = parUrl.get(lien.url);
            if (!ajoute) continue;
            const choisi = meilleurTexte(fragment, lien.texte, ajoute);
            if (choisi === ajoute) lien.origineTexte = "tavily-extract";
            lien.texte = choisi;
          }
        } catch {
          /* on garde le texte déjà obtenu et on tente la lecture directe */
        }
      }
    }
    const encore = liens.filter((l) => !fragmentPresent(fragment, l.texte));
    if (encore.length) {
      const lus = await Promise.all(encore.map((lien) => lirePage(lien, fetchImpl, verifierUrl, signalOu(delai, LIMITES.timeoutMs))));
      const parUrl = new Map(lus.map((p) => [p.url, p]));
      for (const lien of liens) {
        const lu = parUrl.get(lien.url);
        if (!lu) continue;
        const choisi = meilleurTexte(fragment, lien.texte, lu.texte);
        if (choisi && choisi === lu.texte && lu.texte !== lien.texte) lien.origineTexte = lu.origineTexte || "http";
        lien.texte = choisi;
        if (!lien.titre && lu.titre) lien.titre = lu.titre;
        lien.erreur = lien.texte ? null : lu.erreur;
      }
    }
    const pages = liens.map((lien) => ({
      url: lien.url,
      titre: lien.titre || "",
      texte: lien.texte || "",
      fragmentTrouve: Boolean(lien.texte) && fragmentPresent(fragment, lien.texte),
      erreur: lien.texte ? null : (lien.erreur || "texte introuvable"),
      origineTexte: lien.origineTexte || "",
    }));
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
