// Prépare un pack de personnage : détourage, découpage, alignement des poses.
// Usage : npm run sprites -- <config.json> <dossier des images sources>
//
// Deux sources possibles, combinables dans la même config :
// - "sheets" : planches de poses sur fond vert uni. Chaque personnage trouvé sur la
//   planche (lu ligne par ligne, de gauche à droite) reçoit le nom suivant de "poses".
// - "frames" : une image par pose (fond vert ou blanc).
// - "derived" : une pose fabriquée à partir de deux autres (ex. clignement).
//
// Toutes les poses sont ensuite alignées : pieds sur la même ligne, tête au même
// centre horizontal. C'est ce qui évite l'effet « une autre image » au changement.
// Un aperçu de contrôle (_controle.png) superpose chaque pose à la pose de repos.

import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { backgroundAlpha, keepMainComponents, blendPatch, alphaBBox, transplantRegions } from './lib/sprites.mjs';
import { estimateKey, keyAlpha, despill, findFigures, figureAnchor, alignLayout } from './lib/sheet.mjs';

const [configPath, srcDir] = process.argv.slice(2);
if (!configPath || !srcDir) {
  console.error('Usage : npm run sprites -- <config.json> <dossier des images sources>');
  process.exit(1);
}
const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
const outDir = config.outDir;
await fs.mkdir(path.join(outDir, 'cases'), { recursive: true });

async function loadRGB(file, scale = 1) {
  let img = sharp(path.join(srcDir, file)).flatten({ background: '#ffffff' }).removeAlpha();
  if (scale !== 1) {
    const meta = await sharp(path.join(srcDir, file)).metadata();
    img = img.resize(Math.round(meta.width * scale));
  }
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { rgb: new Uint8Array(data), W: info.width, H: info.height };
}

const isWhite = (key) => key.every((v) => v > 235);

/** Détourage selon le fond : blanc (ancienne méthode) ou couleur unie (chroma key). */
function cutout(rgb, W, H, def = {}) {
  const key = estimateKey(rgb, W, H);
  if (isWhite(key)) {
    const holeMean = def.fillHoles === false ? Infinity : undefined;
    return { alpha: backgroundAlpha(rgb, W, H, { holeMean }), key, white: true };
  }
  const alpha = keyAlpha(rgb, W, H, { key });
  despill(rgb, alpha, W, H, key);
  return { alpha, key, white: false };
}

/** Isole une région (boîte + masque) dans ses propres tampons. */
function crop(rgb, alpha, W, bbox, keep = () => true) {
  const [x0, y0, x1, y1] = bbox;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const r = new Uint8Array(w * h * 3);
  const a = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y0 + y) * W + (x0 + x);
      const q = y * w + x;
      r.set(rgb.subarray(p * 3, p * 3 + 3), q * 3);
      a[q] = keep(p) ? alpha[p] : 0;
    }
  }
  return { rgb: r, alpha: a, W: w, H: h };
}

const frames = {}; // clé -> { rgb, alpha, W, H, white, offsetY, alignWith }

// --- Planches ----------------------------------------------------------------
const sheetHeights = {}; // hauteur de la pose de référence de chaque planche
for (const sheet of config.sheets ?? []) {
  let scale = 1;
  // Deuxième planche : mise à l'échelle pour que sa pose de référence ait la même
  // taille que la pose "idle" de la première.
  if (sheet.ref && sheetHeights.idle) {
    const probe = await loadRGB(sheet.src);
    const { alpha } = cutout(probe.rgb, probe.W, probe.H);
    const figs = findFigures(alpha, probe.W, probe.H);
    const i = sheet.poses.indexOf(sheet.ref);
    scale = sheetHeights.idle / (figs[i].bbox[3] - figs[i].bbox[1]);
  }
  const { rgb, W, H } = await loadRGB(sheet.src, scale);
  const { alpha, white } = cutout(rgb, W, H);
  const figs = findFigures(alpha, W, H);
  if (figs.length !== sheet.poses.length) {
    console.warn(`⚠ ${sheet.src} : ${figs.length} personnages trouvés pour ${sheet.poses.length} noms de poses`);
  }
  figs.forEach((f, i) => {
    const name = sheet.poses[i];
    if (!name || name === '-' || name === sheet.ref) return; // la pose repère ne sert qu'à l'échelle
    const ids = new Set(f.ids);
    const c = crop(rgb, alpha, W, f.bbox, (p) => ids.has(figs.labels[p]));
    frames[name] = { ...c, white, ...(config.frames?.[name] ?? {}) };
    if (name === 'idle' || name === sheet.ref) sheetHeights[name === sheet.ref ? sheet.ref : 'idle'] = f.bbox[3] - f.bbox[1];
    console.log(`✓ ${name} (planche ${sheet.src})`);
  });
}

// --- Images individuelles ----------------------------------------------------
for (const [key, def] of Object.entries(config.frames ?? {})) {
  if (!def.src) continue;
  let { rgb, W, H } = await loadRGB(def.src);
  if (def.patch) {
    const p = await loadRGB(def.patch.src);
    if (p.W !== W || p.H !== H) throw new Error(`${key} : le patch n'a pas la même taille que l'image de base`);
    rgb = blendPatch(rgb, p.rgb, W, H, def.patch.rect, def.patch.feather ?? 12);
  }
  const { alpha: raw, white } = cutout(rgb, W, H, def);
  const alpha = keepMainComponents(raw, W, H, 0.05);
  const c = crop(rgb, alpha, W, alphaBBox(alpha, W, H));
  frames[key] = { ...c, white, ...def };
  console.log(`✓ ${key}`);
}

if (!frames.idle) throw new Error('Il faut une pose "idle"');

// --- Alignement --------------------------------------------------------------
const keys = Object.keys(frames);
const anchors = {};
for (const k of keys) {
  const f = frames[k];
  anchors[k] = figureAnchor(f.alpha, f.W, [0, 0, f.W - 1, f.H - 1]);
  // Un grand accessoire (arme sur l'épaule) fausse le centre calculé : la config peut le fixer (0..1).
  if (f.centerX != null) anchors[k] = { ...anchors[k], cx: f.centerX * f.W };
}
const layout = alignLayout(
  keys.map((k) => {
    const f = frames[k];
    // alignWith : reprendre l'ancre d'une autre pose (ex. clignement = même dessin que idle).
    const anchor = f.alignWith ? anchors[f.alignWith] : anchors[k];
    return { bbox: [0, 0, f.W - 1, f.H - 1], anchor, offsetY: f.offsetY ?? 0 };
  }),
  8,
);

function toRGBA({ rgb, alpha, W, H, white }) {
  const rgba = Buffer.alloc(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    const a = alpha[p] / 255;
    for (let c = 0; c < 3; c++) {
      const v = rgb[p * 3 + c];
      // Fond blanc : retirer le blanc mélangé aux bords semi-transparents.
      rgba[p * 4 + c] = white && a > 0 && a < 1 ? Math.max(0, Math.min(255, Math.round((v - 255 * (1 - a)) / a))) : v;
    }
    rgba[p * 4 + 3] = alpha[p];
  }
  return rgba;
}

const outH = config.outputHeight;
const scale = outH / layout.height;
const outW = Math.round(layout.width * scale);
const placed = {};
// anchorX / groundY : position des pieds dans le cadre (0..1), pour l'ombre au sol
// et pour retourner le personnage autour de son axe plutôt que du centre du cadre.
const manifest = {
  name: config.name,
  width: outW,
  height: outH,
  anchorX: +(layout.ax / layout.width).toFixed(4),
  groundY: +(layout.ay / layout.height).toFixed(4),
  frames: {},
};

for (const [i, k] of keys.entries()) {
  const f = frames[k];
  const { dx, dy } = layout.placements[i];
  const layer = await sharp(toRGBA(f), { raw: { width: f.W, height: f.H, channels: 4 } }).png().toBuffer();
  placed[k] = await sharp({ create: { width: layout.width, height: layout.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: layer, left: dx, top: dy }])
    .png()
    .toBuffer();
  const file = `${k}.png`;
  await sharp(placed[k]).resize(outW, outH).png().toFile(path.join(outDir, file));
  manifest.frames[k] = file;
  // Case isolée, utile pour demander une variante de visage (yeux fermés, parole…).
  await sharp(layer).png().toFile(path.join(outDir, 'cases', file));
}

// --- Poses dérivées : zones d'une pose greffées sur une autre ------------------
// Ex. idle_blink = idle avec les yeux fermés d'idle_content. Coordonnées en pixels
// de l'image finale (outW × outH), zones elliptiques adoucies (voir transplantRegions).
for (const [k, def] of Object.entries(config.derived ?? {})) {
  const raw = async (name) => (await sharp(path.join(outDir, `${name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
  const out = transplantRegions(await raw(def.base), await raw(def.from), outW, outH, def.regions);
  await sharp(out, { raw: { width: outW, height: outH, channels: 4 } }).png().toFile(path.join(outDir, `${k}.png`));
  manifest.frames[k] = `${k}.png`;
}

// --- Aperçu de contrôle : chaque pose à 50 % par-dessus idle, sur fond sombre ---
const tiles = [];
for (const k of keys) {
  const ghost = await sharp(placed[k]).ensureAlpha().linear([1, 1, 1, 0.55], [0, 0, 0, 0]).png().toBuffer();
  tiles.push(
    await sharp({ create: { width: layout.width, height: layout.height, channels: 4, background: '#1d2b3a' } })
      .composite([{ input: placed.idle }, { input: ghost }])
      .png()
      .toBuffer(),
  );
}
const cols = Math.min(4, tiles.length);
const tw = Math.round(layout.width * 0.5);
const th = Math.round(layout.height * 0.5);
const small = await Promise.all(tiles.map((t) => sharp(t).resize(tw, th).png().toBuffer()));
await sharp({ create: { width: tw * cols, height: th * Math.ceil(tiles.length / cols), channels: 4, background: '#111' } })
  .composite(small.map((input, i) => ({ input, left: (i % cols) * tw, top: Math.floor(i / cols) * th })))
  .png()
  .toFile(path.join(outDir, '_controle.png'));

// --- Icône et répliques --------------------------------------------------------
if (config.icon) {
  // Carré autour de la tête de la pose demandée (dans le cadre aligné).
  const meta = { w: layout.width, h: layout.height };
  const k = config.icon.frame ?? 'idle';
  const i = keys.indexOf(k);
  const cx = Math.round(anchors[k].cx + layout.placements[i].dx);
  const top = layout.placements[i].dy;
  const size = Math.min(meta.w, Math.round(frames[k].H * (config.icon.headRatio ?? 0.45)));
  const left = Math.max(0, Math.min(meta.w - size, cx - (size >> 1)));
  await sharp(placed[k]).extract({ left, top: Math.max(0, top), width: size, height: size }).resize(64, 64).png().toFile(path.join(outDir, 'icon.png'));
  manifest.icon = 'icon.png';
}
if (config.lines) {
  await fs.copyFile(config.lines, path.join(outDir, 'lines.json'));
  manifest.lines = 'lines.json';
}

await fs.writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Pack écrit dans ${outDir} (${outW}×${outH}) — contrôle : ${path.join(outDir, '_controle.png')}`);
