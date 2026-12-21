// Processus principal Electron : fenêtre transparente, toujours au premier plan,
// qui laisse passer les clics sauf sur le personnage.
const { app, BrowserWindow, ipcMain, protocol, screen, Tray, Menu, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = app.getAppPath();
const WIN_W = 260;
const WIN_H = 340;

// Pack privé (ignoré par Git) s'il existe, sinon le personnage de démonstration.
function resolvePackDir() {
  const privateDir = path.join(ROOT, 'assets-private');
  if (fs.existsSync(privateDir)) {
    for (const name of fs.readdirSync(privateDir)) {
      const dir = path.join(privateDir, name);
      if (fs.existsSync(path.join(dir, 'manifest.json'))) return dir;
    }
  }
  return path.join(ROOT, 'characters', 'placeholder');
}
const PACK_DIR = resolvePackDir();
const STATE_FILE = path.join(app.getPath('userData'), 'state.json');

const MIME = { '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp' };

protocol.registerSchemesAsPrivileged([
  { scheme: 'pack', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

function readState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return {}; }
}
function writeState(patch) {
  const next = { ...readState(), ...patch };
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(next, null, 2));
}

// Position initiale : la dernière connue si elle est encore visible, sinon en bas à droite.
function initialPosition() {
  const { x, y } = readState();
  if (Number.isFinite(x) && Number.isFinite(y)) {
    const visible = screen.getAllDisplays().some(({ workArea: a }) =>
      x + WIN_W / 2 >= a.x && x + WIN_W / 2 <= a.x + a.width && y + WIN_H / 2 >= a.y && y + WIN_H / 2 <= a.y + a.height);
    if (visible) return { x, y };
  }
  const a = screen.getPrimaryDisplay().workArea;
  return { x: a.x + a.width - WIN_W - 24, y: a.y + a.height - WIN_H };
}

let win;
let tray;

function createWindow() {
  const { x, y } = initialPosition();
  win = new BrowserWindow({
    x, y, width: WIN_W, height: WIN_H,
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  win.setAlwaysOnTop(true, 'floating');
  // Par défaut les clics traversent la fenêtre ; `forward` garde les mousemove
  // pour que la page détecte quand la souris passe sur le personnage.
  win.setIgnoreMouseEvents(true, { forward: true });

  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(ROOT, 'dist', 'index.html'));
}

function createTray() {
  const manifest = JSON.parse(fs.readFileSync(path.join(PACK_DIR, 'manifest.json'), 'utf8'));
  const iconPath = manifest.icon ? path.join(PACK_DIR, manifest.icon) : path.join(ROOT, 'build', 'tray.png');
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip(`${manifest.name} — compagnon de bureau`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Afficher / masquer', click: () => (win.isVisible() ? win.hide() : win.show()) },
    { label: 'Replacer en bas à droite', click: () => {
      const a = screen.getPrimaryDisplay().workArea;
      const pos = { x: a.x + a.width - WIN_W - 24, y: a.y + a.height - WIN_H };
      win.setPosition(pos.x, pos.y);
      writeState(pos);
    } },
    { type: 'separator' },
    { label: 'Quitter', role: 'quit' },
  ]));
}

// --- IPC ---
ipcMain.handle('pack:get', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(PACK_DIR, 'manifest.json'), 'utf8'));
  return manifest;
});

ipcMain.on('mouse:over-character', (_e, over) => {
  if (!win) return;
  if (over) win.setIgnoreMouseEvents(false);
  else win.setIgnoreMouseEvents(true, { forward: true });
});

let drag = null;
ipcMain.on('drag:start', (_e, { screenX, screenY }) => {
  const [wx, wy] = win.getPosition();
  drag = { screenX, screenY, wx, wy };
});
ipcMain.on('drag:move', (_e, { screenX, screenY }) => {
  if (!drag) return;
  win.setPosition(Math.round(drag.wx + screenX - drag.screenX), Math.round(drag.wy + screenY - drag.screenY));
});
ipcMain.on('drag:end', () => {
  if (!drag) return;
  drag = null;
  const [x, y] = win.getPosition();
  writeState({ x, y });
});

app.whenReady().then(() => {
  protocol.handle('pack', async (request) => {
    const file = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '');
    const full = path.resolve(PACK_DIR, file);
    if (!full.startsWith(path.resolve(PACK_DIR) + path.sep)) return new Response('Interdit', { status: 403 });
    try {
      const body = await fs.promises.readFile(full);
      return new Response(body, {
        headers: {
          'content-type': MIME[path.extname(full)] ?? 'application/octet-stream',
          'access-control-allow-origin': '*',
        },
      });
    } catch {
      return new Response('Introuvable', { status: 404 });
    }
  });
  createWindow();
  createTray();
  console.log(`[companion] pack : ${PACK_DIR}`);
});

app.on('window-all-closed', () => app.quit());
