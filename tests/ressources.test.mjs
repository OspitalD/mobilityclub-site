// Les pages ressources/*.html sont générées depuis scripts/ressources/fiches/*.json.
// Ce test échoue si une page a été modifiée à la main ou si une fiche n'a pas été régénérée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('chaque page ressource correspond à sa fiche', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ressources-'));
  execFileSync('node', ['scripts/ressources/generer.mjs'], { env: { ...process.env, RESSOURCES_SORTIE: tmp } });
  const pages = fs.readdirSync(tmp);
  assert.ok(pages.length > 0);
  for (const p of pages) {
    assert.equal(fs.readFileSync(path.join('ressources', p), 'utf8'), fs.readFileSync(path.join(tmp, p), 'utf8'),
      `ressources/${p} ne correspond pas à sa fiche : lance node scripts/ressources/generer.mjs`);
  }
});
