import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backgroundAlpha, keepMainComponents, blendPatch, alphaBBox, transplantRegions } from '../scripts/lib/sprites.mjs';

// Image RGB W×H : fond blanc pur, anneau noir, intérieur de la couleur `inside`.
function ringImage(inside = 246, W = 40, H = 40) {
  const rgb = new Uint8Array(W * H * 3).fill(255);
  for (let y = 5; y <= 34; y++)
    for (let x = 5; x <= 34; x++) {
      const border = x === 5 || x === 34 || y === 5 || y === 34;
      rgb.fill(border ? 0 : inside, (y * W + x) * 3, (y * W + x) * 3 + 3);
    }
  return { rgb, W, H };
}

test('le fond blanc relié au bord devient transparent', () => {
  const { rgb, W, H } = ringImage();
  const a = backgroundAlpha(rgb, W, H);
  assert.equal(a[0], 0);
  assert.equal(a[2 * W + 2], 0);
});

test('le blanc légèrement ombré enfermé reste opaque (vêtements blancs)', () => {
  const { rgb, W, H } = ringImage(246);
  const a = backgroundAlpha(rgb, W, H);
  assert.equal(a[20 * W + 20], 255);
  assert.equal(a[5 * W + 5], 255);
});

test('un trou de blanc pur enfermé (entre cheveux et épaules) devient transparent', () => {
  const { rgb, W, H } = ringImage(255);
  const a = backgroundAlpha(rgb, W, H, { minHoleSize: 50 });
  assert.equal(a[20 * W + 20], 0);
  assert.ok(a[5 * W + 5] > 0, 'le contour reste visible');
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

// RGBA W×H d'une seule couleur.
function solid(W, H, rgba) {
  const a = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) a.set(rgba, i * 4);
  return a;
}

test('greffe : le centre de la zone vient de la source décalée, le reste est intact', () => {
  const W = 40, H = 40;
  const base = solid(W, H, [200, 200, 200, 255]);
  const src = solid(W, H, [0, 0, 0, 255]);
  src.set([10, 20, 30, 255], (12 * W + 23) * 4); // pixel repère à (23, 12) dans la source
  const out = transplantRegions(base, src, W, H, [{ cx: 20, cy: 10, rx: 6, ry: 4, dx: 3, dy: 2, feather: 2 }]);
  assert.deepEqual([...out.slice((10 * W + 20) * 4, (10 * W + 20) * 4 + 4)], [10, 20, 30, 255]);
  assert.deepEqual([...out.slice((30 * W + 30) * 4, (30 * W + 30) * 4 + 4)], [200, 200, 200, 255]);
  // bord adouci : ni la base pure ni la source pure
  const edge = out[(10 * W + 25) * 4];
  assert.ok(edge > 0 && edge < 200, `bord adouci attendu, reçu ${edge}`);
});

test('greffe : l\'alpha de la base est conservé et ryTop étend la zone vers le haut', () => {
  const W = 40, H = 40;
  const base = solid(W, H, [200, 200, 200, 120]);
  const src = solid(W, H, [0, 0, 0, 255]);
  const out = transplantRegions(base, src, W, H, [{ cx: 20, cy: 20, rx: 8, ry: 3, ryTop: 9, dx: 0, dy: 0, feather: 1 }]);
  assert.equal(out[(20 * W + 20) * 4 + 3], 120);
  assert.equal(out[(13 * W + 20) * 4], 0, 'au-dessus du centre, dans ryTop');
  assert.equal(out[(27 * W + 20) * 4], 200, 'en dessous, hors de ry');
});
