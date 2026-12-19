/**
 * Les chiffres de l’étude sur 25 textes doivent rester ceux du moteur.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

test("l’étude sur 25 textes reprend les scores du moteur", () => {
  const script = new URL("../../outils/benchmark-25.mjs", import.meta.url).pathname;
  const r = spawnSync(process.execPath, [script, "--verifier"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const data = JSON.parse(readFileSync(new URL("../../outils/benchmark-25.json", import.meta.url), "utf8"));
  assert.equal(data.resultats.length, 25);
  const page = readFileSync(new URL("../../guides/test-detecteur-ia-25-textes.html", import.meta.url), "utf8");
  for (const item of data.resultats) {
    assert.match(page, new RegExp(`<td>${item.id}</td>`));
    if (item.ia != null) {
      const pct = String(item.ia).replace(".", ",");
      assert.match(page, new RegExp(`${pct}(?:&nbsp;| )%`));
    }
  }
  assert.match(page, /40,5/);
  assert.match(page, /100&nbsp;%|100 %/);
});
