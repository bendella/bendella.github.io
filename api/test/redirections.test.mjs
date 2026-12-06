import assert from "node:assert/strict";
import test from "node:test";
import { executerRecherche, reinitialiserLimite } from "../lib/moteur.js";
import { urlPublique, urlPubliqueResolue } from "../lib/urls.js";

const PHRASE = "Puis on a fait trois interventions de nuit, et là tout est devenu plus clair";

function page(corps, statut = 200, location = null) {
  const octets = new TextEncoder().encode(corps);
  return {
    ok: statut >= 200 && statut < 300,
    status: statut,
    headers: { get: (n) => (n.toLowerCase() === "content-type" ? "text/html" : n.toLowerCase() === "location" ? location : null) },
    body: null,
    async arrayBuffer() { return octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength); },
  };
}

async function chercher(suiteRedirection) {
  reinitialiserLimite();
  const demandes = [];
  const fetchImpl = async (url, opts = {}) => {
    const u = String(url);
    demandes.push({ u, redirect: opts.redirect });
    if (u.includes("duckduckgo")) return page('<a class="result__a" href="https://exemple.org/depart">Départ</a>');
    return suiteRedirection(u);
  };
  const sortie = await executerRecherche({ fragments: [PHRASE], env: {}, fetchImpl, verifierUrl: async (v) => urlPublique(v), ip: "test-redirection" });
  const lue = sortie.corps.resultats[0].pages.find((p) => p.url.includes("/depart"));
  return { lue, demandes };
}

test("une redirection vers une adresse interne est refusée avant d’être demandée", async () => {
  const { lue, demandes } = await chercher((u) => (u.includes("/depart") ? page("", 302, "http://169.254.169.254/latest/meta-data/") : page("secret")));
  assert.equal(lue.erreur, "adresse refusée");
  assert.equal(demandes.some((d) => d.u.includes("169.254")), false);
  assert.ok(demandes.filter((d) => !d.u.includes("duckduckgo")).every((d) => d.redirect === "manual"));
});

test("une redirection vers une page publique est suivie", async () => {
  const { lue } = await chercher((u) => (u.includes("/depart") ? page("", 301, "/arrivee") : page(`<article><p>${PHRASE} sur le terrain.</p></article>`)));
  assert.equal(lue.erreur, null);
  assert.equal(lue.fragmentTrouve, true);
});

test("une boucle de redirections s’arrête", async () => {
  const { lue, demandes } = await chercher((u) => page("", 302, u.endsWith("a") ? "/b" : "/a"));
  assert.equal(lue.erreur, "trop de redirections");
  assert.ok(demandes.length <= 8);
});

test("une IPv4 interne déguisée en IPv6 est refusée", () => {
  assert.equal(urlPublique("http://[::ffff:127.0.0.1]/"), false);
  assert.equal(urlPublique("http://[::ffff:7f00:1]/"), false);
  assert.equal(urlPublique("http://[::ffff:a9fe:a9fe]/"), false);
  assert.equal(urlPublique("http://[::ffff:5db8:d822]/"), true);
});

test("sans réponse du DNS, l’adresse est refusée", async () => {
  assert.equal(await urlPubliqueResolue("https://nom-qui-n-existe-pas.invalid/"), false);
});
