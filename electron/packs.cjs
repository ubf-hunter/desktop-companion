// Packs de personnages : liste, choix et accès aux fichiers. Sans Electron, testé.
const fs = require('node:fs');
const path = require('node:path');

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/** Packs valides : les privés (assets-private/, ignoré par Git) puis la démonstration. */
function listPacks(root) {
  const packs = [];
  for (const parent of ['assets-private', 'characters']) {
    const base = path.join(root, parent);
    if (!fs.existsSync(base)) continue;
    for (const id of fs.readdirSync(base).sort()) {
      const dir = path.join(base, id);
      const manifest = readJSON(path.join(dir, 'manifest.json'));
      if (!manifest || packs.some((p) => p.id === id)) continue;
      const lines = manifest.lines ? readJSON(path.join(dir, manifest.lines)) : null;
      packs.push({ id, dir, name: manifest.name ?? id, manifest, motivates: Boolean(lines?.motivation?.length || lines?.discours?.length) });
    }
  }
  return packs;
}

function choosePack(packs, wanted) {
  return packs.find((p) => p.id === wanted) ?? packs[0];
}

/** « /<pack>/<fichier> » -> chemin réel, ou null si inconnu ou hors du dossier du pack. */
function resolvePackFile(packs, pathname) {
  const [, id, ...rest] = decodeURIComponent(pathname).split('/');
  const pack = packs.find((p) => p.id === id);
  if (!pack || !rest.length) return null;
  const full = path.resolve(pack.dir, rest.join('/'));
  return full.startsWith(path.resolve(pack.dir) + path.sep) ? full : null;
}

module.exports = { listPacks, choosePack, resolvePackFile };
