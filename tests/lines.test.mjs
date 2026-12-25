import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickSpeech, readingMs } from '../src/lines.js';

const lines = { motivation: ['court 1', 'court 2'], discours: [['a', 'b', 'c']] };

test('un tirage bas donne un discours entier, un tirage haut une phrase seule', () => {
  assert.deepEqual(pickSpeech(lines, null, () => 0.1), ['a', 'b', 'c']);
  assert.deepEqual(pickSpeech(lines, null, () => 0.99), ['court 2']);
});

test('ne répète pas le dernier texte quand il y a le choix', () => {
  for (let i = 0; i < 50; i++) assert.notEqual(pickSpeech({ motivation: ['x', 'y'] }, 'x')[0], 'x');
  assert.deepEqual(pickSpeech({ motivation: ['x'] }, 'x'), ['x']);
});

test('un pack sans motivation ne plante pas', () => {
  assert.equal(pickSpeech({}, null).length, 1);
});

test('le temps de lecture suit la longueur, avec des bornes', () => {
  assert.ok(readingMs('Oui.') >= 2500);
  assert.ok(readingMs('x'.repeat(100)) > readingMs('x'.repeat(40)));
  assert.ok(readingMs('x'.repeat(5000)) <= 12000);
});
