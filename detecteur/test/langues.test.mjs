/**
 * Les pages anglaises (/en/) sont générées depuis les pages françaises.
 * Ce test échoue si une phrase française n'a pas de traduction, si les
 * pages générées ne sont plus à jour, ou si une langue retirée est encore là.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("versions traduites complètes et à jour", () => {
  const script = new URL("../../outils/generer-langues.mjs", import.meta.url).pathname;
  const r = spawnSync(process.execPath, [script, "--verifier"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});
