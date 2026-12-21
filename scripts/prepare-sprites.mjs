// Prépare un pack de personnage à partir d'images sur fond blanc.
// Usage : npm run sprites -- <config.json> <dossier des images sources>
// Exemple : npm run sprites -- sprites/frieren.json "C:/mes-images/frieren"
//
// Pour chaque image : détourage (seul le blanc relié au bord devient transparent),
// suppression des petits éléments détachés, éventuel patch (ex. yeux fermés),
// puis recadrage COMMUN à toutes les images pour que les poses restent alignées.

import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { backgroundAlpha, keepMainComponents, blendPatch, alphaBBox } from './lib/sprites.mjs';

const [configPath, srcDir] = process.argv.slice(2);
if (!configPath || !srcDir) {
  console.error('Usage : npm run sprites -- <config.json> <dossier des images sources>');
  process.exit(1);
}

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));

async function loadRGB(file) {
  const { data, info } = await sharp(path.join(srcDir, file))
    .flatten({ background: '#ffffff' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { rgb: new Uint8Array(data), W: info.width, H: info.height };
}

const frames = {};
for (const [key, def] of Object.entries(config.frames)) {
  let { rgb, W, H } = await loadRGB(def.src);
  if (def.patch) {
    const p = await loadRGB(def.patch.src);
    if (p.W !== W || p.H !== H) throw new Error(`${key} : le patch n'a pas la même taille que l'image de base`);
    rgb = blendPatch(rgb, p.rgb, W, H, def.patch.rect, def.patch.feather ?? 12);
  }
  // fillHoles: false = garder les zones blanches enfermées (vêtements aussi blancs que le fond).
  const holeMean = def.fillHoles === false ? Infinity : undefined;
  const alpha = keepMainComponents(backgroundAlpha(rgb, W, H, { holeMean }), W, H, 0.05);
  frames[key] = { rgb, alpha, W, H };
  console.log(`✓ ${key}`);
}

// Recadrage commun : union des boîtes englobantes, avec une marge.
const first = Object.values(frames)[0];
let box = null;
for (const f of Object.values(frames)) {
  if (f.W !== first.W || f.H !== first.H) throw new Error('Toutes les images doivent avoir la même taille');
  const b = alphaBBox(f.alpha, f.W, f.H);
  if (!b) continue;
  box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b;
}
const margin = 8;
const left = Math.max(0, box[0] - margin);
const top = Math.max(0, box[1] - margin);
const width = Math.min(first.W, box[2] + margin + 1) - left;
const height = Math.min(first.H, box[3] + margin + 1) - top;

const outDir = config.outDir;
await fs.mkdir(outDir, { recursive: true });
const scale = config.outputHeight / height;
const outW = Math.round(width * scale);

function toRGBA({ rgb, alpha, W, H }) {
  const rgba = Buffer.alloc(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    const a = alpha[p] / 255;
    for (let c = 0; c < 3; c++) {
      // Bords semi-transparents : on retire le blanc mélangé au trait, sinon une
      // frange claire apparaît sur un bureau sombre.
      const v = rgb[p * 3 + c];
      rgba[p * 4 + c] = a > 0 && a < 1 ? Math.max(0, Math.min(255, Math.round((v - 255 * (1 - a)) / a))) : v;
    }
    rgba[p * 4 + 3] = alpha[p];
  }
  return sharp(rgba, { raw: { width: W, height: H, channels: 4 } });
}

const manifest = { name: config.name, width: outW, height: config.outputHeight, frames: {} };
for (const [key, f] of Object.entries(frames)) {
  const file = `${key}.png`;
  await toRGBA(f)
    .extract({ left, top, width, height })
    .resize(outW, config.outputHeight)
    .png()
    .toFile(path.join(outDir, file));
  manifest.frames[key] = file;
}

if (config.icon) {
  const f = frames[config.icon.frame];
  const [x0, y0, x1, y1] = config.icon.rect;
  await toRGBA(f)
    .extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
    .resize(64, 64)
    .png()
    .toFile(path.join(outDir, 'icon.png'));
  manifest.icon = 'icon.png';
}

await fs.writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Pack écrit dans ${outDir} (${outW}×${config.outputHeight})`);
