import assert from "node:assert/strict";
import test from "node:test";
import handler from "../recherche.js";
import { extraireTexteHtml, fragmentPresent } from "../lib/extraire.js";
import { extraireTextePdf } from "../lib/pdf.js";
import { deflateSync } from "node:zlib";
import { LIMITES, choisirFournisseur, executerRecherche, liensDuckDuckGo, reinitialiserLimite, validerFragments } from "../lib/moteur.js";
import { origineAutorisee, urlPublique } from "../lib/urls.js";

const PHRASE = "Puis on a fait trois interventions de nuit, et là tout est devenu plus clair";

test("le texte principal ignore le script et la navigation", () => {
  const html = `<html><head><title>Journal &amp; nuit</title></head><body>
    <nav>Menu secret</nav>
    <script>const secret = "ne pas lire";</script>
    <article><p>Puis on a fait trois interventions de nuit, et l&agrave; tout est devenu plus clair.</p></article>
    <footer>Pied de page</footer></body></html>`;
  const texte = extraireTexteHtml(html);
  assert.match(texte, /interventions de nuit/);
  assert.equal(texte.includes("secret"), false);
  assert.equal(texte.includes("Menu secret"), false);
  assert.equal(texte.includes("Pied de page"), false);
  assert.equal(fragmentPresent(PHRASE, texte), true);
  assert.equal(fragmentPresent(PHRASE, "Un bulletin météo sans rapport avec le stage."), false);
});

test("les liens DuckDuckGo décodent uddg et ignorent le moteur lui-même", () => {
  const cible = "https://exemple.org/nuit";
  const html = `
    <a class="result__a" href="//duckduckgo.com/l/?uddg=${encodeURIComponent(cible)}&amp;rut=1">Journal <b>de nuit</b></a>
    <a class="result__a" href="https://duckduckgo.com/html/">DuckDuckGo</a>
    <a class="result__a" href="http://127.0.0.1/secret">local</a>`;
  const liens = liensDuckDuckGo(html);
  assert.deepEqual(liens.map((l) => l.url), [cible]);
  assert.match(liens[0].titre, /Journal/);
});

test("les adresses locales et les origines sont filtrées", () => {
  assert.equal(urlPublique("https://exemple.org/a"), true);
  assert.equal(urlPublique("http://127.0.0.1/latest"), false);
  assert.equal(urlPublique("http://169.254.169.254/"), false);
  assert.equal(urlPublique("http://10.0.0.5/"), false);
  assert.equal(urlPublique("file:///etc/passwd"), false);
  assert.equal(urlPublique("https://user:secret@exemple.org/"), false);
  assert.equal(origineAutorisee("https://bendella.github.io"), true);
  assert.equal(origineAutorisee("https://detecteuriaplagiat.com"), true);
  assert.equal(origineAutorisee("https://www.detecteuriaplagiat.com"), true);
  assert.equal(origineAutorisee("http://detecteuriaplagiat.com"), false);
  assert.equal(origineAutorisee("http://localhost:8765"), true);
  assert.equal(origineAutorisee("http://127.0.0.1:4173"), true);
  assert.equal(origineAutorisee("https://evil.example"), false);
});

test("le choix de fournisseur suit les clés, sinon DuckDuckGo", () => {
  assert.equal(choisirFournisseur({}), "duckduckgo");
  assert.equal(choisirFournisseur({ SERPER_API_KEY: "s", BRAVE_API_KEY: "b" }), "serper");
  assert.equal(choisirFournisseur({ TAVILY_API_KEY: "t", SERPER_API_KEY: "s" }), "tavily");
  assert.equal(choisirFournisseur({ BRAVE_API_KEY: "b" }), "brave");
  assert.match(validerFragments(["seulement trois mots supplementaires"]), /8 et 40/);
  assert.equal(validerFragments([PHRASE]), "");
  assert.equal(LIMITES.maxFragments, 4);
  assert.equal(LIMITES.maxPages, 3);
});

test("une page sans la phrase n’est pas marquée retenue, même si le moteur l’a listée", async () => {
  reinitialiserLimite();
  const htmlMoteur = `
    <a class="result__a" href="https://exemple.org/nuit">Nuit</a>
    <a class="result__a" href="https://exemple.org/meteo">Météo</a>`;
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.includes("duckduckgo")) return reponse(htmlMoteur, "text/html");
    if (u.includes("exemple.org/nuit")) {
      return reponse(`<article><p>${PHRASE} sur le terrain.</p></article>`, "text/html");
    }
    return reponse("<article><p>Bulletin météo de la semaine, sans le fragment.</p></article>", "text/html");
  };
  const sortie = await executerRecherche({
    fragments: [PHRASE],
    env: {},
    fetchImpl,
    verifierUrl: async () => true,
    ip: "test-retenue",
  });
  assert.equal(sortie.statut, 200);
  assert.equal(sortie.corps.fournisseur, "duckduckgo");
  assert.equal(sortie.corps.secours, true);
  const pages = sortie.corps.resultats[0].pages;
  const nuit = pages.find((p) => p.url.includes("/nuit"));
  const meteo = pages.find((p) => p.url.includes("/meteo"));
  assert.equal(nuit.fragmentTrouve, true);
  assert.match(nuit.texte, /interventions de nuit/);
  assert.equal(meteo.fragmentTrouve, false);
});

const FRAGMENT_MAINTENANCE = "La maintenance préventive consiste à intervenir sur un équipement avant que celui-ci ne soit défaillant";

test("la phrase de maintenance reste reconnue malgré accents, traits d’union et espaces", () => {
  const deforme = "La   maintenance preventive consiste a intervenir\nsur un equipement avant que celui-ci ne soit defaillant.";
  assert.equal(fragmentPresent(FRAGMENT_MAINTENANCE, deforme), true);
  assert.equal(fragmentPresent(FRAGMENT_MAINTENANCE, "La maintenance préventive est un concept général sans la suite de la phrase."), false);
});

test("Tavily fournit le texte : pas de lecture directe si la phrase est déjà là, Extract pour le PDF", async () => {
  reinitialiserLimite();
  const appels = [];
  const fetchImpl = async (url, opts = {}) => {
    const u = String(url);
    appels.push(u);
    if (u.includes("api.tavily.com/search")) {
      return reponseJson({
        results: [
          { url: "https://fr.wikipedia.org/wiki/Maintenance", title: "Maintenance", raw_content: `Article.\n${FRAGMENT_MAINTENANCE}\nSuite.` },
          { url: "https://fr.mainsim.com/blog/maintenance-preventive-et-curative", title: "Blog", raw_content: "La maintenance préventive réduit les pannes, sans reprendre la phrase cherchée." },
          { url: "http://dspace.univ-tiaret.dz/bitstream/123456789/11990/8/chapitre.pdf", title: "Mémoire", raw_content: null },
        ],
      });
    }
    if (u.includes("api.tavily.com/extract")) {
      const body = JSON.parse(opts.body);
      assert.equal(body.urls.includes("https://fr.wikipedia.org/wiki/Maintenance"), false);
      return reponseJson({
        results: [
          { url: "http://dspace.univ-tiaret.dz/bitstream/123456789/11990/8/chapitre.pdf", raw_content: `Chapitre 1.\n${FRAGMENT_MAINTENANCE}\n` },
          { url: "https://fr.mainsim.com/blog/maintenance-preventive-et-curative", raw_content: "Toujours pas la phrase exacte dans l’extrait." },
        ],
      });
    }
    if (u.includes("mainsim")) return reponse("<article><p>Page du blog sans la phrase exacte du fragment.</p></article>", "text/html");
    throw new Error(`lecture directe inattendue : ${u}`);
  };
  const sortie = await executerRecherche({
    fragments: [FRAGMENT_MAINTENANCE],
    env: { TAVILY_API_KEY: "test" },
    fetchImpl,
    verifierUrl: async () => true,
    ip: "test-tavily",
  });
  assert.equal(sortie.statut, 200);
  assert.equal(sortie.corps.fournisseur, "tavily");
  const pages = sortie.corps.resultats[0].pages;
  const wiki = pages.find((p) => p.url.includes("wikipedia"));
  const blog = pages.find((p) => p.url.includes("mainsim"));
  const pdf = pages.find((p) => p.url.includes("dspace"));
  assert.equal(wiki.fragmentTrouve, true);
  assert.equal(wiki.origineTexte, "tavily");
  assert.equal(wiki.erreur, null);
  assert.equal(pdf.fragmentTrouve, true);
  assert.equal(pdf.origineTexte, "tavily-extract");
  assert.equal(blog.fragmentTrouve, false);
  assert.equal(appels.some((u) => u.includes("wikipedia")), false);
  assert.equal(appels.some((u) => u.includes("dspace") && !u.includes("tavily")), false);
});

test("si Tavily n’a pas la phrase, la lecture directe et le PDF de secours comptent", async () => {
  reinitialiserLimite();
  const pdf = pdfAvecPhrase(FRAGMENT_MAINTENANCE);
  const fetchImpl = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("api.tavily.com/search")) {
      return reponseJson({ results: [{ url: "https://exemple.org/memoire.pdf", title: "Mémoire", raw_content: "" }] });
    }
    if (u.includes("api.tavily.com/extract")) return reponseJson({ results: [] });
    assert.match(u, /memoire\.pdf/);
    assert.match(opts.headers["User-Agent"], /Chrome/);
    return reponseOctets(pdf, "application/pdf");
  };
  const sortie = await executerRecherche({
    fragments: [FRAGMENT_MAINTENANCE],
    env: { TAVILY_API_KEY: "test" },
    fetchImpl,
    verifierUrl: async () => true,
    ip: "test-pdf",
  });
  const page = sortie.corps.resultats[0].pages[0];
  assert.equal(page.fragmentTrouve, true);
  assert.equal(page.origineTexte, "pdf");
  assert.match(page.texte, /défaillant/);
});

test("un PDF FlateDecode rend le texte des chaînes", () => {
  const phrase = "Bonjour le texte du memoire";
  const contenu = Buffer.from(`BT (${phrase}) Tj ET`, "latin1");
  const comp = deflateSync(contenu);
  const pdf = Buffer.concat([
    Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Filter /FlateDecode /Length ${comp.length} >>\nstream\n`, "latin1"),
    comp,
    Buffer.from("\nendstream\nendobj\n%%EOF", "latin1"),
  ]);
  assert.match(extraireTextePdf(pdf), /Bonjour le texte/);
  assert.equal(extraireTextePdf(Buffer.from("pas un pdf")), "");
});

test("le handler refuse une origine étrangère et accepte bendella.github.io", async () => {
  reinitialiserLimite();
  const refuse = fauxRes();
  await handler(fauxReq("https://evil.example", { fragments: [PHRASE] }), refuse);
  assert.equal(refuse.statusCode, 403);

  const fetchImpl = async () => reponse('<a class="result__a" href="https://exemple.org/vide">Vide</a>', "text/html");
  const original = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try {
    const ok = fauxRes();
    await handler(fauxReq("https://bendella.github.io", { fragments: [PHRASE] }), ok);
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.headers["Access-Control-Allow-Origin"], "https://bendella.github.io");
    assert.equal(ok.payload.secours, true);
    const domaine = fauxRes();
    await handler(fauxReq("https://www.detecteuriaplagiat.com", { fragments: [PHRASE] }), domaine);
    assert.equal(domaine.statusCode, 200);
    assert.equal(domaine.headers["Access-Control-Allow-Origin"], "https://www.detecteuriaplagiat.com");
  } finally {
    globalThis.fetch = original;
  }
});

function pdfAvecPhrase(phrase) {
  let corps = "";
  for (const c of phrase) {
    const code = c.codePointAt(0);
    if (code < 128 && c !== "(" && c !== ")" && c !== "\\") corps += c;
    else corps += `\\${code.toString(8).padStart(3, "0")}`;
  }
  const flux = `BT (${corps}) Tj ET`;
  return Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Length ${Buffer.byteLength(flux, "latin1")} >>\nstream\n${flux}\nendstream\nendobj\n%%EOF`, "latin1");
}

function reponseJson(obj) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => "application/json" },
    async json() { return obj; },
    body: null,
    async arrayBuffer() { return new TextEncoder().encode(JSON.stringify(obj)).buffer; },
  };
}

function reponseOctets(buf, type) {
  const octets = new Uint8Array(buf);
  return {
    ok: true,
    status: 200,
    headers: { get: (n) => (n.toLowerCase() === "content-type" ? type : null) },
    body: null,
    async arrayBuffer() {
      return octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength);
    },
  };
}

function reponse(corps, type) {
  const octets = new TextEncoder().encode(corps);
  return {
    ok: true,
    status: 200,
    headers: { get: (n) => (n.toLowerCase() === "content-type" ? type : n.toLowerCase() === "location" ? null : null) },
    async arrayBuffer() {
      return octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength);
    },
    body: null,
  };
}

function fauxReq(origin, body) {
  return { method: "POST", headers: { origin }, body, socket: { remoteAddress: "203.0.113.5" } };
}

function fauxRes() {
  return {
    statusCode: 0,
    headers: {},
    payload: null,
    setHeader(cle, valeur) { this.headers[cle] = valeur; },
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.payload = obj; },
    end() {},
  };
}
