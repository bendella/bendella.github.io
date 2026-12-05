import assert from "node:assert/strict";
import test from "node:test";
import { classerPages, fragmentDansTexte } from "../lib/web.js";

const PHRASE = "Puis on a fait trois interventions de nuit, et là tout est devenu plus clair";

test("le fragment doit être dans le texte lu, pas seulement cité par le moteur", () => {
  assert.equal(fragmentDansTexte(PHRASE, `Préambule. ${PHRASE} sur le terrain.`), true);
  assert.equal(fragmentDansTexte(PHRASE, "Une page sur la météo, sans cette phrase."), false);
  const classes = classerPages(PHRASE, [
    { url: "https://exemple.org/nuit", titre: "Nuit", texte: `Récit. ${PHRASE}.` },
    { url: "https://exemple.org/meteo", titre: "Météo", texte: "Pluie et vent toute la semaine." },
    { url: "https://exemple.org/vide", titre: "Vide", texte: "", erreur: "page 403" },
  ]);
  assert.deepEqual(classes.retenues.map((p) => p.url), ["https://exemple.org/nuit"]);
  assert.equal(classes.nonVerifiees.length, 2);
  assert.match(classes.nonVerifiees[1].raison, /403/);
});
