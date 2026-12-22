import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyAlpha, findFigures, figureAnchor, alignLayout } from '../scripts/lib/sheet.mjs';

const GREEN = [0, 230, 60];

/** Image unie de la couleur `bg`, avec des rectangles {x0,y0,x1,y1,color}. */
function sheet(W, H, rects, bg = GREEN) {
  const rgb = new Uint8Array(W * H * 3);
  for (let p = 0; p < W * H; p++) rgb.set(bg, p * 3);
  for (const r of rects) for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) rgb.set(r.color, (y * W + x) * 3);
  return rgb;
}

test('le fond vert devient transparent, le personnage reste opaque, y compris ses yeux verts', () => {
  const rgb = sheet(40, 40, [
    { x0: 10, y0: 10, x1: 30, y1: 30, color: [250, 248, 245] },
    { x0: 15, y0: 15, x1: 18, y1: 18, color: [60, 160, 120] }, // œil vert-bleu
  ]);
  const a = keyAlpha(rgb, 40, 40);
  assert.equal(a[0], 0);
  assert.equal(a[20 * 40 + 20], 255);
  assert.equal(a[16 * 40 + 16], 255);
});

test('la couleur du fond est estimée sur les bords (vert pas tout à fait pur)', () => {
  const rgb = sheet(30, 30, [{ x0: 10, y0: 10, x1: 20, y1: 20, color: [200, 190, 230] }], [20, 210, 70]);
  const a = keyAlpha(rgb, 30, 30);
  assert.equal(a[0], 0);
  assert.equal(a[15 * 30 + 15], 255);
});

test('les personnages sont trouvés et rangés par ligne puis par colonne ; les petits morceaux rattachés', () => {
  const W = 120, H = 100;
  const rgb = sheet(W, H, [
    { x0: 70, y0: 5, x1: 100, y1: 45, color: [240, 240, 240] }, // ligne 1, colonne 2
    { x0: 10, y0: 8, x1: 40, y1: 45, color: [240, 240, 240] }, // ligne 1, colonne 1
    { x0: 42, y0: 10, x1: 44, y1: 12, color: [240, 240, 240] }, // mèche détachée près du 1er
    { x0: 20, y0: 55, x1: 50, y1: 95, color: [240, 240, 240] }, // ligne 2
  ]);
  const figs = findFigures(keyAlpha(rgb, W, H), W, H);
  assert.equal(figs.length, 3);
  assert.deepEqual(figs[0].bbox, [10, 8, 43, 44]); // mèche incluse
  assert.deepEqual(figs[1].bbox, [70, 5, 99, 44]);
  assert.deepEqual(figs[2].bbox, [20, 55, 49, 94]);
});

test("l'ancre : pieds en bas de la boîte, centre horizontal pris sur la tête", () => {
  const W = 60, H = 60;
  // Tête centrée sur x=20, corps qui s'étend vers la droite (bâton, cape…)
  const rgb = sheet(W, H, [
    { x0: 14, y0: 5, x1: 26, y1: 20, color: [240, 240, 240] },
    { x0: 14, y0: 20, x1: 50, y1: 50, color: [240, 240, 240] },
  ]);
  const alpha = keyAlpha(rgb, W, H);
  const [fig] = findFigures(alpha, W, H);
  const { cx, bottom } = figureAnchor(alpha, W, fig.bbox);
  assert.equal(bottom, 49);
  assert.ok(Math.abs(cx - 20) < 3, `cx=${cx}`);
});

test("l'alignement place toutes les ancres au même point, avec un décalage vertical optionnel", () => {
  const layout = alignLayout(
    [
      { bbox: [10, 0, 50, 100], anchor: { cx: 30, bottom: 100 } },
      { bbox: [0, 40, 80, 90], anchor: { cx: 20, bottom: 90 }, offsetY: 15 },
    ],
    4,
  );
  const [a, b] = layout.placements;
  // Le point d'ancrage commun est exposé (pour l'ombre et le retournement).
  assert.equal(a.dx + 30, layout.ax);
  assert.equal(a.dy + 100, layout.ay);
  // L'ancre de chacun tombe au même x ; le second est remonté de 15 px.
  assert.equal(a.dx + 30, b.dx + 20);
  assert.equal(a.dy + 100, b.dy + 90 + 15);
  // Tout tient dans le cadre avec la marge.
  for (const [p, f] of [[a, [10, 0, 50, 100]], [b, [0, 40, 80, 90]]]) {
    assert.ok(p.dx + f[0] >= 4 && p.dy + f[1] >= 4);
    assert.ok(p.dx + f[2] <= layout.width - 4 && p.dy + f[3] <= layout.height - 4);
  }
});
