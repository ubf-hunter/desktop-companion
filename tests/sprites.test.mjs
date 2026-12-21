import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backgroundAlpha, keepMainComponents, blendPatch, alphaBBox } from '../scripts/lib/sprites.mjs';

// Image RGB de W×H remplie de blanc, avec un anneau noir et un intérieur blanc.
function ringImage(W = 20, H = 20) {
  const rgb = new Uint8Array(W * H * 3).fill(255);
  for (let y = 5; y <= 14; y++)
    for (let x = 5; x <= 14; x++) {
      const border = x === 5 || x === 14 || y === 5 || y === 14;
      if (border) rgb.fill(0, (y * W + x) * 3, (y * W + x) * 3 + 3);
    }
  return { rgb, W, H };
}

test('le fond blanc relié au bord devient transparent', () => {
  const { rgb, W, H } = ringImage();
  const a = backgroundAlpha(rgb, W, H);
  assert.equal(a[0], 0);
  assert.equal(a[2 * W + 2], 0);
});

test('le blanc enfermé dans le contour reste opaque (vêtements blancs)', () => {
  const { rgb, W, H } = ringImage();
  const a = backgroundAlpha(rgb, W, H);
  assert.equal(a[10 * W + 10], 255);
  assert.equal(a[5 * W + 5], 255);
});

test('les petits éléments détachés (traits, étincelles) sont retirés', () => {
  const W = 30, H = 30;
  const alpha = new Uint8Array(W * H);
  for (let y = 5; y < 25; y++) for (let x = 5; x < 20; x++) alpha[y * W + x] = 255; // corps
  alpha[2 * W + 27] = 255; // tache isolée
  const out = keepMainComponents(alpha, W, H, 0.05);
  assert.equal(out[10 * W + 10], 255);
  assert.equal(out[2 * W + 27], 0);
});

test('le patch remplace seulement sa zone', () => {
  const W = 10, H = 10;
  const base = new Uint8Array(W * H * 3).fill(10);
  const patch = new Uint8Array(W * H * 3).fill(200);
  const out = blendPatch(base, patch, W, H, [3, 3, 7, 7], 0);
  assert.equal(out[(5 * W + 5) * 3], 200);
  assert.equal(out[(0 * W + 0) * 3], 10);
  assert.equal(out[(9 * W + 9) * 3], 10);
});

test('la boîte englobante couvre les pixels opaques', () => {
  const W = 10, H = 10;
  const alpha = new Uint8Array(W * H);
  alpha[2 * W + 3] = 255;
  alpha[7 * W + 8] = 128;
  assert.deepEqual(alphaBBox(alpha, W, H), [3, 2, 8, 7]);
});
