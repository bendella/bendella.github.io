/**
 * Le nom de l'éditeur ne doit plus apparaître, et Jekyll ne doit pas
 * publier les fichiers de travail.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const RACINE = new URL("../../", import.meta.url);

function lire(rel) {
  return readFileSync(new URL(rel, RACINE), "utf8");
}

function fichiers(dir, acc = []) {
  for (const nom of readdirSync(dir)) {
    if (nom === ".git" || nom === "node_modules") continue;
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) fichiers(chemin, acc);
    else if (/\.(html|xml|js|css|json|md)$/.test(nom)) acc.push(chemin);
  }
  return acc;
}

test("ni le nom ni la ville de l'éditeur dans les pages publiées", () => {
  const racine = new URL(".", RACINE).pathname;
  const ignores = ["/traductions/", "/outils/", "/.git/", "/api/", "/detecteur/test/", "/README.md", "/package.json"];
  for (const fichier of fichiers(racine)) {
    if (ignores.some((p) => fichier.includes(p) || fichier.endsWith("/README.md"))) continue;
    const texte = readFileSync(fichier, "utf8");
    assert.doesNotMatch(texte, /Abdeljalil|Oujda/, fichier);
    const sansCompte = texte
      .replaceAll("bendella2004@gmail.com", "")
      .replaceAll("bendella2004", "");
    assert.doesNotMatch(sansCompte, /bendella/i, fichier);
    if (/\.(html|js|css|xml)$/.test(fichier)) {
      assert.doesNotMatch(texte, /bendella-github-io\.vercel\.app/, fichier);
    }
  }
});

test("seuls le français et l’anglais restent publiés", () => {
  for (const code of ["ar", "hi", "zh", "tr"]) {
    assert.equal(existsSync(new URL(`${code}/`, RACINE)), false, code);
    assert.equal(existsSync(new URL(`assets/i18n/${code}.js`, RACINE)), false, code);
  }
  const plan = lire("sitemap.xml");
  assert.doesNotMatch(plan, /\/(ar|hi|zh|tr)\//);
  assert.match(plan, /https:\/\/detecteuriaplagiat\.com\/a-propos\.html/);
  assert.match(plan, /https:\/\/detecteuriaplagiat\.com\/en\/a-propos\.html/);
  assert.equal(existsSync(new URL("en/a-propos.html", RACINE)), true);
  assert.equal(existsSync(new URL("detecteur/guides/index.html", RACINE)), true);
});

test("Jekyll exclut les fichiers de travail et publie le site", () => {
  assert.equal(existsSync(new URL(".nojekyll", RACINE)), false);
  const cfg = lire("_config.yml");
  for (const chemin of ["README.md", "outils", "traductions", "api", "detecteur/test", "package.json", "vercel.json", ".claude"]) {
    assert.match(cfg, new RegExp(`- ${chemin.replace(".", "\\.")}`));
  }
  for (const chemin of ["CNAME", "ads.txt", "robots.txt", "sitemap.xml", "favicon.ico", "404.html"]) {
    assert.match(cfg, new RegExp(`- ${chemin}`));
  }
  assert.equal(existsSync(new URL("assets/i18n/en.js", RACINE)), true);
  assert.equal(existsSync(new URL("assets/og.png", RACINE)), true);
  assert.equal(existsSync(new URL("detecteur/app.js", RACINE)), true);
});
