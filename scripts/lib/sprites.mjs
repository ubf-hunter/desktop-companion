// Fonctions pures de préparation des sprites (aucune dépendance), testées dans tests/.

/** Un pixel est « fond » s'il est presque blanc et peu saturé. */
function isNearWhite(rgb, i, tol) {
  const r = rgb[i], g = rgb[i + 1], b = rgb[i + 2];
  return r >= 255 - tol && g >= 255 - tol && b >= 255 - tol;
}

/**
 * Calcule l'alpha du personnage :
 * 1. le blanc RELIÉ AU BORD de l'image devient transparent (remplissage par diffusion) ;
 * 2. les zones blanches ENFERMÉES (ex. entre une couette et l'épaule) deviennent aussi
 *    transparentes si leur blanc est « pur » (moyenne ≥ holeMean). Les vêtements blancs,
 *    toujours un peu ombrés (≈ 246–250), restent opaques ;
 * 3. les pixels en bordure du fond reçoivent un alpha adouci.
 */
export function backgroundAlpha(rgb, W, H, { tolerance = 8, holeMean = 252.5, holeFloor = 240, minHoleSize = 200 } = {}) {
  const bg = new Uint8Array(W * H);
  const stack = [];
  const push = (x, y) => {
    const p = y * W + x;
    if (!bg[p] && isNearWhite(rgb, p * 3, tolerance)) {
      bg[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
  for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
  while (stack.length) {
    const p = stack.pop();
    const x = p % W, y = (p - x) / W;
    if (x > 0) push(x - 1, y);
    if (x < W - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < H - 1) push(x, y + 1);
  }

  // Trous enfermés : composantes de pixels très clairs non reliées au bord.
  const light = (p) => rgb[p * 3] >= holeFloor && rgb[p * 3 + 1] >= holeFloor && rgb[p * 3 + 2] >= holeFloor;
  const seen = new Uint8Array(W * H);
  for (let s0 = 0; s0 < W * H; s0++) {
    if (bg[s0] || seen[s0] || !light(s0)) continue;
    const comp = [s0];
    seen[s0] = 1;
    let sum = 0;
    for (let k = 0; k < comp.length; k++) {
      const p = comp[k];
      sum += rgb[p * 3] + rgb[p * 3 + 1] + rgb[p * 3 + 2];
      const x = p % W, y = (p - x) / W;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
        if (q >= 0 && !bg[q] && !seen[q] && light(q)) { seen[q] = 1; comp.push(q); }
      }
    }
    if (comp.length >= minHoleSize && sum / comp.length / 3 >= holeMean) for (const p of comp) bg[p] = 1;
  }

  const alpha = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p++) {
    if (bg[p]) continue;
    const x = p % W, y = (p - x) / W;
    const touchesBg =
      (x > 0 && bg[p - 1]) || (x < W - 1 && bg[p + 1]) ||
      (y > 0 && bg[p - W]) || (y < H - 1 && bg[p + W]);
    if (!touchesBg) { alpha[p] = 255; continue; }
    // Bord : plus le pixel est clair, plus il est transparent (anticrénelage).
    const i = p * 3;
    const light = (rgb[i] + rgb[i + 1] + rgb[i + 2]) / 3;
    alpha[p] = Math.max(0, Math.min(255, Math.round(((255 - light) / 90) * 255)));
  }
  return alpha;
}

/** Garde les zones opaques dont la taille dépasse `minRatio` de la plus grande. */
export function keepMainComponents(alpha, W, H, minRatio = 0.05) {
  const label = new Int32Array(W * H).fill(-1);
  const sizes = [];
  for (let s = 0; s < W * H; s++) {
    if (!alpha[s] || label[s] !== -1) continue;
    const id = sizes.length;
    let size = 0;
    const stack = [s];
    label[s] = id;
    while (stack.length) {
      const p = stack.pop();
      size++;
      const x = p % W, y = (p - x) / W;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
        if (q >= 0 && alpha[q] && label[q] === -1) { label[q] = id; stack.push(q); }
      }
    }
    sizes.push(size);
  }
  const max = Math.max(0, ...sizes);
  const out = new Uint8Array(alpha);
  for (let p = 0; p < W * H; p++) {
    if (label[p] !== -1 && sizes[label[p]] < max * minRatio) out[p] = 0;
  }
  return out;
}

/**
 * Colle la zone `rect` = [x0, y0, x1, y1] de `patch` sur `base` (RGB, même taille),
 * avec un fondu de `feather` pixels sur les bords pour éviter toute couture.
 */
export function blendPatch(base, patch, W, H, rect, feather = 12) {
  const [x0, y0, x1, y1] = rect;
  const out = new Uint8Array(base);
  for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
      const d = Math.min(x - x0, x1 - x, y - y0, y1 - y);
      const t = feather > 0 ? Math.min(1, (d + 1) / feather) : 1;
      const i = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) out[i + c] = Math.round(base[i + c] * (1 - t) + patch[i + c] * t);
    }
  }
  return out;
}

/** Boîte englobante [x0, y0, x1, y1] des pixels non transparents, ou null. */
export function alphaBBox(alpha, W, H) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (alpha[y * W + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : [x0, y0, x1, y1];
}

/**
 * Greffe des zones elliptiques d'une image RGBA source dans une image RGBA de base
 * (ex. les yeux fermés d'une pose posés sur la pose de repos, pour le clignement).
 * Chaque zone : centre (cx, cy), rayons rx / ry (ryTop pour la moitié haute, si
 * différent), décalage (dx, dy) vers la source, bord adouci sur `feather` pixels.
 * L'alpha de la base est conservé.
 */
export function transplantRegions(base, src, W, H, regions) {
  const out = new Uint8Array(base);
  for (const r of regions) {
    const f = r.feather ?? 3;
    const top = r.ryTop ?? r.ry;
    for (let y = Math.max(0, Math.floor(r.cy - top)); y <= Math.min(H - 1, Math.ceil(r.cy + r.ry)); y++) {
      for (let x = Math.max(0, Math.floor(r.cx - r.rx)); x <= Math.min(W - 1, Math.ceil(r.cx + r.rx)); x++) {
        const sx = x + r.dx, sy = y + r.dy;
        if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
        const ry = y < r.cy ? top : r.ry;
        const d = Math.hypot((x - r.cx) / r.rx, (y - r.cy) / ry);
        const depth = (1 - d) * Math.min(r.rx, ry); // distance approx. au bord, en pixels
        if (depth <= 0) continue;
        const t = f > 0 ? Math.min(1, depth / f) : 1;
        const i = (y * W + x) * 4, j = (sy * W + sx) * 4;
        for (let c = 0; c < 3; c++) out[i + c] = Math.round(base[i + c] * (1 - t) + src[j + c] * t);
      }
    }
  }
  return out;
}
