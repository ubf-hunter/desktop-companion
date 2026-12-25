import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const { listPacks, choosePack, resolvePackFile } = createRequire(import.meta.url)('../electron/packs.cjs');

function fakeRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'packs-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const add = (dir, manifest, lines) => {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
    if (manifest) fs.writeFileSync(path.join(root, dir, 'manifest.json'), typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
    if (lines) fs.writeFileSync(path.join(root, dir, 'lines.json'), JSON.stringify(lines));
  };
  add('characters/placeholder', { name: 'Démo', frames: {} });
  add('assets-private/a', { name: 'A', frames: {}, lines: 'lines.json' }, { pause: ['x'] });
  add('assets-private/b', { name: 'B', frames: {}, lines: 'lines.json' }, { discours: [['un', 'deux']] });
  add('assets-private/sources', null);
  add('assets-private/casse', '{ pas du json');
  return root;
}

test('liste les packs valides, privés d\'abord, et repère ceux qui motivent', (t) => {
  const packs = listPacks(fakeRoot(t));
  assert.deepEqual(packs.map((p) => [p.id, p.name, p.motivates]), [['a', 'A', false], ['b', 'B', true], ['placeholder', 'Démo', false]]);
});

test('choisit le pack mémorisé, sinon le premier', (t) => {
  const packs = listPacks(fakeRoot(t));
  assert.equal(choosePack(packs, 'b').id, 'b');
  assert.equal(choosePack(packs, 'disparu').id, 'a');
  assert.equal(choosePack(packs, undefined).id, 'a');
});

test('un fichier demandé reste dans le dossier de son pack', (t) => {
  const packs = listPacks(fakeRoot(t));
  assert.equal(resolvePackFile(packs, '/b/idle.png'), path.join(packs[1].dir, 'idle.png'));
  assert.equal(resolvePackFile(packs, '/b/../a/lines.json'), null);
  assert.equal(resolvePackFile(packs, '/b/%2e%2e/a/lines.json'), null);
  assert.equal(resolvePackFile(packs, '/inconnu/idle.png'), null);
});
