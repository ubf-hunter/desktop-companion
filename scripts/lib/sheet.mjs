// Fonctions pures pour découper une planche de poses sur fond uni (vert de
// préférence) et aligner les poses entre elles. Aucune dépendance : testables.

/** Couleur du fond : médiane des pixels du bord de l'image. */
export function estimateKey(rgb, W, H) {
  const ch = [[], [], []];
  const push = (x, y) => {
    const i = (y * W + x) * 3;
    for (let c = 0; c < 3; c++) ch[c].push(rgb[i + c]);
  };
  for (let x = 0; x < W; x++) push(x, 0), push(x, H - 1);
  for (let y = 0; y < H; y++) push(0, y), push(W - 1, y);
  return ch.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
}

/**
 * Transparence par « chroma key ». On mesure à quel point un pixel est dominé par
 * la couleur du fond (ex. vert : g - max(r, b)), rapporté à celle du fond. Un œil
 * vert-bleu ou un ombrage reste opaque : sa dominance est bien plus faible.
 */
export function keyAlpha(rgb, W, H, { key = estimateKey(rgb, W, H), clear = 0.75, solid = 0.35 } = {}) {
  const d = key.indexOf(Math.max(...key));
  const o = [0, 1, 2].filter((c) => c !== d);
  const kc = key[d] - Math.max(key[o[0]], key[o[1]]);
  const alpha = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p++) {
    const i = p * 3;
    const s = (rgb[i + d] - Math.max(rgb[i + o[0]], rgb[i + o[1]])) / kc;
    alpha[p] = s >= clear ? 0 : s <= solid ? 255 : Math.round(((clear - s) / (clear - solid)) * 255);
  }
  return alpha;
}

/** Retire le reflet vert des bords semi-transparents (modifie rgb). */
export function despill(rgb, alpha, W, H, key) {
  const d = key.indexOf(Math.max(...key));
  const o = [0, 1, 2].filter((c) => c !== d);
  for (let p = 0; p < W * H; p++) {
    if (alpha[p] === 255 || alpha[p] === 0) continue;
    const i = p * 3;
    rgb[i + d] = Math.min(rgb[i + d], Math.max(rgb[i + o[0]], rgb[i + o[1]]));
  }
  return rgb;
}

/** Composantes connexes (4-voisinage) des pixels non transparents. */
function label(alpha, W, H) {
  const labels = new Int32Array(W * H).fill(-1);
  const comps = [];
  const stack = [];
  for (let s = 0; s < W * H; s++) {
    if (!alpha[s] || labels[s] !== -1) continue;
    const id = comps.length;
    const c = { id, size: 0, bbox: [W, H, -1, -1] };
    labels[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop();
      const x = p % W;
      const y = (p / W) | 0;
      c.size++;
      if (x < c.bbox[0]) c.bbox[0] = x;
      if (y < c.bbox[1]) c.bbox[1] = y;
      if (x > c.bbox[2]) c.bbox[2] = x;
      if (y > c.bbox[3]) c.bbox[3] = y;
      for (const q of [x > 0 && p - 1, x < W - 1 && p + 1, y > 0 && p - W, y < H - 1 && p + W]) {
        if (q !== false && alpha[q] && labels[q] === -1) {
          labels[q] = id;
          stack.push(q);
        }
      }
    }
    comps.push(c);
  }
  return { labels, comps };
}

const gap = (a, b) => Math.max(0, a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]);
const union = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

/**
 * Personnages d'une planche, rangés par ligne puis par colonne. Les petits
 * morceaux détachés (mèche, bout de bâton) sont rattachés au personnage le plus
 * proche ; les poussières lointaines sont ignorées.
 * Renvoie [{ bbox, ids }] ; le tableau porte aussi `labels` pour extraire chaque masque.
 */
export function findFigures(alpha, W, H, { minRatio = 0.08, attachRatio = 0.15 } = {}) {
  const { labels, comps } = label(alpha, W, H);
  if (!comps.length) return Object.assign([], { labels });
  const max = Math.max(...comps.map((c) => c.size));
  const figs = comps.filter((c) => c.size >= max * minRatio).map((c) => ({ bbox: [...c.bbox], ids: [c.id] }));
  for (const c of comps) {
    if (c.size >= max * minRatio) continue;
    let best = null;
    for (const f of figs) {
      const g = gap(c.bbox, f.bbox);
      if (g <= (f.bbox[3] - f.bbox[1]) * attachRatio && (!best || g < best.g)) best = { f, g };
    }
    if (best) {
      best.f.ids.push(c.id);
      best.f.bbox = union(best.f.bbox, c.bbox);
    }
  }
  // Rangement : par ligne (centres verticaux proches), puis de gauche à droite.
  const cy = (f) => (f.bbox[1] + f.bbox[3]) / 2;
  const rows = [];
  for (const f of [...figs].sort((a, b) => cy(a) - cy(b))) {
    const row = rows.find((r) => Math.abs(cy(f) - r.cy) < r.h / 2);
    if (row) row.items.push(f);
    else rows.push({ cy: cy(f), h: f.bbox[3] - f.bbox[1], items: [f] });
  }
  const ordered = rows.flatMap((r) => r.items.sort((a, b) => a.bbox[0] - b.bbox[0]));
  return Object.assign(ordered, { labels });
}

/**
 * Point d'ancrage d'un personnage : pieds = bas de sa boîte ; centre horizontal =
 * centre de masse du haut du corps (la tête), qui ne bouge pas quand un bras,
 * la cape ou un objet dépasse d'un côté.
 */
export function figureAnchor(alpha, W, bbox, { headRatio = 0.3 } = {}) {
  const [x0, y0, x1, y1] = bbox;
  const yEnd = y0 + Math.max(1, Math.round((y1 - y0) * headRatio));
  let sum = 0;
  let sx = 0;
  for (let y = y0; y <= yEnd; y++) {
    for (let x = x0; x <= x1; x++) {
      const a = alpha[y * W + x];
      sum += a;
      sx += a * x;
    }
  }
  return { cx: sum ? sx / sum : (x0 + x1) / 2, bottom: y1 };
}

/**
 * Cadre commun où toutes les ancres tombent au même point. `offsetY` remonte une
 * pose (ex. lévitation) au lieu de la poser au sol.
 * Renvoie { width, height, placements: [{ dx, dy }] } : décalage à appliquer aux
 * coordonnées source de chaque pose.
 */
export function alignLayout(frames, margin = 8) {
  const off = (f) => f.offsetY ?? 0;
  const ax = margin + Math.ceil(Math.max(...frames.map((f) => f.anchor.cx - f.bbox[0])));
  const ay = margin + Math.max(...frames.map((f) => f.anchor.bottom + off(f) - f.bbox[1]));
  const right = Math.ceil(Math.max(...frames.map((f) => f.bbox[2] - f.anchor.cx)));
  const below = Math.max(...frames.map((f) => f.bbox[3] - f.anchor.bottom - off(f)));
  return {
    ax,
    ay,
    width: ax + right + margin + 1,
    height: ay + below + margin + 1,
    placements: frames.map((f) => ({ dx: Math.round(ax - f.anchor.cx), dy: ay - f.anchor.bottom - off(f) })),
  };
}
