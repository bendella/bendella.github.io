/**
 * Pièges repris de `.claude/skills/detection-plagiat-ia/tests/test_analyser.py`,
 * plus la réécriture et la lecture PDF / docx.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { analyserDocument, chargerTexte } from "../lib/analyse.js";
import { extrairePdf, extraireXmlDocx, ouvrirFichier } from "../lib/extraction.js";
import { genererRapport } from "../lib/rapport.js";
import { appliquerSuggestion, suggerer } from "../lib/reecriture.js";
import { creerZip, deflateRaw } from "../lib/zip.js";

const RACINE = new URL("../../.claude/skills/detection-plagiat-ia/tests/exemples/", import.meta.url);

function fixture() {
  const doc = chargerTexte("rapport_test.txt", readFileSync(new URL("rapport_test.txt", RACINE), "utf8")).doc;
  const src = chargerTexte("source_web_maintenance.txt", readFileSync(new URL("sources/source_web_maintenance.txt", RACINE), "utf8"));
  const avis = {
    similitudes: { C97: { verdict: "reformulation", source: "source_web_maintenance.txt" } },
    ia: { P1: { verdict: "humain" } },
  };
  return analyserDocument(doc, [src], { avis });
}

test("copie exacte, source web et copie déguisée en cyrillique", () => {
  const res = fixture();
  const exactes = res.correspondances.filter((c) => c.type === "exacte");
  assert.ok(exactes.length >= 3);
  assert.equal(res.sources[0].url, "https://exemple.org/maintenance-postes");
  assert.ok(exactes.some((c) => c.texteDocument.includes("zоnеs")));
});

test("reformulation confirmée par la lecture, citation hors du taux, bibliographie exclue", () => {
  const res = fixture();
  assert.ok(res.correspondances.some((c) => c.type.startsWith("reformulation")));
  assert.ok(res.reformulationsAVerifier.some((c) => c.id === "C97"));
  assert.ok(res.scores.citations > 0);
  assert.ok(res.scores.similitudes < 40);
  assert.equal(res.bibliographieExclue, true);
  assert.equal(res.scores.global, 69.2);
  assert.equal(res.scores.similitudes, 32.7);
  assert.equal(res.scores.ia, 44.5);
  assert.equal(res.scores.altere, 8);
  assert.equal(res.scores.citations, 8);
});

test("altérations : autre alphabet et caractère invisible", () => {
  const res = fixture();
  const types = new Set(res.alterations.map((a) => a.type));
  assert.ok(types.has("lettres d'un autre alphabet"));
  assert.ok(types.has("caractère invisible"));
  assert.ok(res.scores.altere > 0);
});

test("paragraphe style assistant et introduction personnelle", () => {
  const res = fixture();
  const dernier = res.passagesIa.at(-1);
  assert.equal(dernier.niveauHeuristique, "ia");
  assert.ok(dernier.indices.tics_de_langage.includes("joue un rôle crucial"));
  assert.equal(res.passagesIa[0].verdict, "humain");
  assert.equal(res.passagesIa[0].origineVerdict, "avis de Claude");
});

test("le global n'est pas la somme des trois scores", () => {
  const res = fixture();
  const s = res.scores;
  assert.ok(s.global <= s.similitudes + s.ia + s.altere);
  assert.ok(s.global >= Math.max(s.similitudes, s.ia, s.altere));
});

test("rapport HTML et fragments de recherche", () => {
  const res = fixture();
  const html = genererRapport(res);
  assert.match(html, /Texte annoté/);
  assert.match(html, /Pistes à vérifier/);
  assert.ok(res.requetes.length);
  assert.ok(res.requetes.every((r) => r.requete.startsWith('"')));
  assert.ok(res.requetes.every((r) => !r.phrase.includes("«") && !r.phrase.includes("»")));
  assert.ok(res.requetes.every((r) => r.mots >= 10 && r.mots <= 14));
  assert.match(res.requetes[0].phrase, /interventions de nuit/);
});

test("texte blanc dans un docx : l'altération est vue et la copie reste détectée", async () => {
  const phrase = "Le lavage sous tension permet d'éliminer ces dépôts sans interrompre l'alimentation des clients. J'ai participé à deux chantiers de lavage à Sudville, et on a eu des soucis avec la pompe haute pression pendant la deuxième journée.";
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p>
<w:r><w:t xml:space="preserve">Le lavage sous </w:t></w:r>
<w:r><w:rPr><w:color w:val="FFFFFF"/></w:rPr><w:t xml:space="preserve">x</w:t></w:r>
<w:r><w:t xml:space="preserve">tension permet d'éliminer ces </w:t></w:r>
<w:r><w:rPr><w:color w:val="FFFFFF"/></w:rPr><w:t xml:space="preserve">zq</w:t></w:r>
<w:r><w:t xml:space="preserve">${phrase.slice("Le lavage sous tension permet d'éliminer ces ".length)}</w:t></w:r>
</w:p></w:body></w:document>`;
  const zip = creerZip([
    { nom: "[Content_Types].xml", data: "<?xml version=\"1.0\"?><Types/>" },
    { nom: "word/document.xml", data: xml },
  ]);
  const ouvert = await ouvrirFichier("devoir.docx", zip);
  assert.ok(ouvert.doc.masques.length >= 2);
  const src = chargerTexte("source_web_maintenance.txt", readFileSync(new URL("sources/source_web_maintenance.txt", RACINE), "utf8"));
  const res = analyserDocument(ouvert.doc, [src]);
  assert.ok(res.alterations.some((a) => a.type === "texte en police blanche"));
  assert.ok(res.correspondances.some((c) => c.type === "exacte" && c.texteDocument.includes("lavage")));
});

test("un zip deflate se relit", async () => {
  const xml = "<w:document><w:body><w:p><w:r><w:t>Bonjour le texte</w:t></w:r></w:p></w:body></w:document>";
  const brut = new TextEncoder().encode(xml);
  const comp = await deflateRaw(brut);
  const zip = creerZip([{ nom: "word/document.xml", data: comp, method: 8, tailleOriginale: brut.length }]);
  const ouvert = await ouvrirFichier("note.docx", zip);
  assert.match(ouvert.doc.texte, /Bonjour le texte/);
});

test("comparaison croisée entre deux copies", () => {
  const commun = "Les isolateurs du poste ont été lavés sous tension au mois de mars par l'équipe de maintenance régionale, avec une pompe haute pression montée sur camion. ";
  const a = chargerTexte("copie_a.txt", `Première copie. ${commun}Le reste est différent et parle de la thermographie.`);
  const b = chargerTexte("copie_b.txt", `Deuxième copie, autre introduction. ${commun}Ici on parle plutôt des disjoncteurs.`);
  const res = analyserDocument(a.doc, [{ ...b, type: "croise" }]);
  assert.equal(res.sources[0].type, "croise");
  assert.ok(res.scores.similitudes > 0);
});

test("réécriture : tic retiré, passif retourné, citation rappelée par le module", () => {
  const texte = "Dans un monde en constante évolution, la maintenance joue un rôle crucial. De plus, elle permet d'optimiser la performance. En outre, la formation constitue un véritable levier. Le rapport est rédigé par l'équipe de nuit.";
  const { suggestions } = suggerer(texte);
  const tic = suggestions.find((s) => /rôle crucial/i.test(s.original));
  assert.ok(tic, "le tic doit être proposé");
  const apres = appliquerSuggestion(texte, tic);
  assert.ok(!/rôle crucial/i.test(apres));
  assert.match(apres, /compte/);
  const passif = suggestions.find((s) => s.categorie === "lourdeur" && /rédige/.test(s.proposition));
  assert.ok(passif);
  assert.match(passif.proposition, /L'équipe de nuit rédige le rapport/);
  const connecteurs = suggestions.filter((s) => s.categorie === "connecteur");
  assert.ok(connecteurs.length >= 1);
});

test("un PDF texte simple est relu", async () => {
  const contenu = "BT /F1 24 Tf 72 700 Td (Maintenance preventive des postes) Tj ET";
  const objets = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${contenu.length} >>\nstream\n${contenu}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objets.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objets.length; i++) pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer << /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const texte = await extrairePdf(new TextEncoder().encode(pdf));
  assert.match(texte, /Maintenance preventive des postes/);
});

test("police blanche repérée dans le XML même sans archive", () => {
  const xml = `<w:p><w:r><w:rPr><w:color w:val="FFFFFF"/></w:rPr><w:t>cache</w:t></w:r><w:r><w:t>visible</w:t></w:r></w:p>`;
  const { texte, masques } = extraireXmlDocx(xml);
  assert.match(texte, /cache/);
  assert.equal(masques[0][2], "texte en police blanche");
  assert.ok(!texte.slice(masques[0][0], masques[0][1]).includes("visible"));
});

test("texte court : pas de 100 % d'IA pour un seul passage, indice moyen à la place", () => {
  const texte = "En outre, il est important de souligner que l'intelligence artificielle joue un rôle crucial dans notre société moderne. De plus, elle permet d'optimiser de nombreux processus. Par ailleurs, il convient de noter que les enjeux éthiques sont nombreux. En conclusion, l'intelligence artificielle représente une opportunité majeure pour l'avenir. Il est essentiel de rester vigilant face aux défis qu'elle soulève. Ainsi, une approche équilibrée s'impose.";
  const res = analyserDocument(chargerTexte("court.txt", texte).doc, []);
  assert.equal(res.passagesIa.length, 1);
  assert.equal(res.scores.iaCourt, true);
  assert.equal(res.scores.ia, null);
  assert.ok(res.scores.iaIndice > 0 && res.scores.iaIndice <= 1);
  assert.notEqual(res.couleurs.ia, "rouge");
  assert.equal(res.scores.global, 0);
  const html = genererRapport(res);
  assert.ok(html.includes("Indice d’IA (texte court)"));
  assert.ok(!html.includes("100,0"));
});

test("texte long : le pourcentage d'IA reste calculé", () => {
  const res = fixture();
  assert.ok(res.passagesIa.length >= 3);
  assert.equal(res.scores.iaCourt, false);
  assert.equal(typeof res.scores.ia, "number");
});

function docxMinimal(nomPrincipal, texte) {
  const rels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${nomPrincipal}"/></Relationships>`;
  const doc = `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${texte}</w:t></w:r></w:p></w:body></w:document>`;
  return creerZip([{ nom: "_rels/.rels", data: rels }, { nom: nomPrincipal, data: doc }]);
}

test("docx dont le document principal s'appelle document2.xml (Word en ligne)", async () => {
  const src = await ouvrirFichier("en-ligne.docx", docxMinimal("word/document2.xml", "Texte du document principal renommé."));
  assert.ok(src.doc.texte.includes("Texte du document principal renommé."));
});

test("ancien format .doc : message clair au lieu d'un échec muet", async () => {
  await assert.rejects(ouvrirFichier("vieux.doc", new Uint8Array(16)), /Enregistrer sous/);
});

test("docx compressé lu sans DecompressionStream (anciens navigateurs)", async () => {
  const xml = `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${"<w:p><w:r><w:t>Phrase compressée lue par le secours.</w:t></w:r></w:p>".repeat(40)}</w:body></w:document>`;
  const brut = new TextEncoder().encode(xml);
  const zip = creerZip([{ nom: "word/document.xml", data: await deflateRaw(brut), method: 8, tailleOriginale: brut.length }]);
  const avant = globalThis.DecompressionStream;
  delete globalThis.DecompressionStream;
  try {
    const src = await ouvrirFichier("ancien-navigateur.docx", zip);
    assert.ok(src.doc.texte.includes("Phrase compressée lue par le secours."));
  } finally {
    globalThis.DecompressionStream = avant;
  }
});

test("docx avec tabulation, <w:t/> vide et saut de ligne : pas de plantage", () => {
  const xml = `<w:document xmlns:w="w"><w:body><w:p><w:r><w:t>Nom</w:t><w:tab/><w:t xml:space="preserve">Prénom </w:t><w:t/><w:t xml:space="preserve"/><w:br/><w:t>Fin &amp; suite</w:t></w:r></w:p></w:body></w:document>`;
  const { texte } = extraireXmlDocx(xml);
  assert.equal(texte, "Nom\tPrénom \nFin & suite\n\n");
});
