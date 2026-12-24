// Processus principal Electron : fenêtre transparente, toujours au premier plan,
// qui laisse passer les clics sauf sur le personnage.
const { app, BrowserWindow, ipcMain, protocol, screen, Tray, Menu, nativeImage, powerMonitor, globalShortcut } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const scheduler = require('./scheduler.cjs');
const { listPacks, choosePack, resolvePackFile } = require('./packs.cjs');

const ROOT = app.getAppPath();
// Même dossier de données en développement et une fois installé (le nom du produit
// installé diffère du nom du paquet, ce qui changerait sinon le dossier).
app.setPath('userData', path.join(app.getPath('appData'), 'desktop-companion'));
// Une seule Frieren à la fois, même si l'appli est relancée (démarrage avec Windows + clic).
if (!app.requestSingleInstanceLock()) app.quit();
// La fenêtre est une bande transparente de toute la largeur de l'écran : le personnage
// s'y déplace en CSS (fluide, synchronisé sur l'écran) au lieu de déplacer la fenêtre.
// La zone vide laisse passer les clics.
const WIN_H = 460; // de la place au-dessus de la tête pour la bulle de dialogue
const SIZES = { small: 70, medium: 90, large: 120 }; // ≈ 1,5 / 2 / 2,7 cm sur un écran 15,6"

const STATE_FILE = path.join(app.getPath('userData'), 'state.json');
const REMINDERS_FILE = path.join(app.getPath('userData'), 'reminders.json');
const DEV_URL = process.env.VITE_DEV_SERVER_URL;

const MIME = { '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp' };

protocol.registerSchemesAsPrivileged([
  { scheme: 'pack', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

function readState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return {}; }
}
// Écriture atomique : fichier temporaire puis renommage, pour ne jamais laisser un JSON tronqué.
function writeJSON(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2));
  fs.renameSync(file + '.tmp', file);
}
function writeState(patch) {
  writeJSON(STATE_FILE, { ...readState(), ...patch });
}

// Personnage affiché : celui choisi dans le menu, sinon le premier pack trouvé.
const packs = listPacks(ROOT);
let pack = choosePack(packs, readState().pack);

function switchPack(id) {
  if (id === pack.id) return;
  pack = choosePack(packs, id);
  writeState({ pack: pack.id });
  // La motivation n'existe que chez les personnages qui ont des discours.
  queue = queue.filter((r) => r.kind !== 'motivation');
  if (current?.kind === 'motivation') current = null;
  reminders.runtime = scheduler.sync(activeConfig(), reminders.runtime, Date.now());
  saveReminders();
  refreshTray();
  win?.webContents.reload(); // la page recharge images et répliques du nouveau pack
}

// Bande : sur l'écran mémorisé (sinon le principal), à la hauteur mémorisée si elle tient.
// Limites verticales de la fenêtre. Elle peut dépasser en haut de l'écran
// (la zone au-dessus de la tête est vide) pour que le personnage monte jusqu'au bord.
function yRange(a) {
  const charH = settings().height;
  // Hauteur réelle : à 125 % ou 150 %, Windows arrondit (460 demandés -> 463 obtenus).
  // Sans en tenir compte, la fenêtre débordait de quelques pixels sur la barre des
  // tâches, sur toute la largeur, et la perturbait. On garde aussi 2 px d'écart.
  const realH = win ? Math.max(WIN_H, win.getBounds().height) : WIN_H + 4;
  return { min: a.y - (realH - charH - 16), max: a.y + a.height - realH - 2 };
}
// Hauteur minimale pour que la bulle d'un rappel soit visible.
const BUBBLE_ROOM = 150;
function yForBubble(a) {
  return a.y - (WIN_H - settings().height - 6 - BUBBLE_ROOM);
}

function stripBounds() {
  const st = readState();
  const displays = screen.getAllDisplays();
  const d = displays.find((x) => x.id === st.displayId) ?? screen.getPrimaryDisplay();
  const a = d.workArea;
  const r = yRange(a);
  const y = Number.isFinite(st.y) ? Math.max(r.min, Math.min(r.max, st.y)) : r.max;
  return { x: a.x, y, width: a.width, height: WIN_H, displayId: d.id };
}

let win;
let tray;

// Démarrage avec Windows. En développement, Windows doit relancer electron.exe avec le
// chemin du projet ; une fois installé, l'exécutable suffit.
function loginItemArgs() {
  return app.isPackaged ? [] : [app.getAppPath()];
}
function startsWithWindows() {
  return app.getLoginItemSettings({ args: loginItemArgs() }).openAtLogin;
}
function setStartsWithWindows(on) {
  app.setLoginItemSettings({ openAtLogin: on, args: loginItemArgs() });
}

function createWindow() {
  const { x, y, width, height } = stripBounds();
  win = new BrowserWindow({
    x, y, width, height,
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
      autoplayPolicy: 'no-user-gesture-required', // le petit son des rappels
      backgroundThrottling: false, // animations régulières même quand la fenêtre n'a pas le focus
    },
  });
  win.setAlwaysOnTop(true, 'floating');
  // À la fermeture, les minuteurs encore actifs ne doivent plus toucher à la fenêtre détruite.
  win.on('closed', () => (win = null));
  // Par défaut les clics traversent la fenêtre ; `forward` garde les mousemove
  // pour que la page détecte quand la souris passe sur le personnage.
  win.setIgnoreMouseEvents(true, { forward: true });

  // Si la page plante, on le note et on la recharge : Frieren ne doit pas disparaître.
  win.webContents.on('render-process-gone', (_e, d) => {
    console.error(`[companion] page plantée : ${d.reason} (${d.exitCode})`);
    if (d.reason !== 'clean-exit') setTimeout(() => win?.reload(), 1000);
  });
  if (process.env.ELECTRON_ENABLE_LOGGING) {
    win.webContents.on('console-message', (e) => console.log(`[page] ${e.message}`));
  }
  // Après un rechargement (changement de personnage, plantage), le rappel affiché a
  // disparu de l'écran : on le remet en tête de file au lieu de bloquer les suivants.
  win.webContents.on('did-finish-load', () => {
    win.setIgnoreMouseEvents(true, { forward: true });
    if (!current) return;
    queue.unshift(current);
    current = null;
    setTimeout(showNext, 2500);
  });
  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(path.join(ROOT, 'dist', 'index.html'));
}

// --- Fenêtre de réglages des rappels (classique, avec cadre et clavier) ---
let settingsWin = null;
function openSettings() {
  if (settingsWin) return settingsWin.focus();
  settingsWin = new BrowserWindow({
    width: 480,
    height: 680,
    title: 'Rappels',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true },
  });
  if (DEV_URL) settingsWin.loadURL(`${DEV_URL}/settings.html`);
  else settingsWin.loadFile(path.join(ROOT, 'dist', 'settings.html'));
  settingsWin.on('closed', () => (settingsWin = null));
}

// --- Rappels ---
// Le processus principal est la source de vérité : il planifie, met en file,
// et la page ne fait qu'afficher la bulle et renvoyer « Fait » ou « Plus tard ».
const TICK_MS = 30_000;
const IDLE_RESET_S = 5 * 60; // 5 min sans clavier ni souris = la pause est déjà prise
let reminders = { config: scheduler.defaultConfig(), runtime: {} };
let queue = [];
let current = null;
let idleReset = false;

// Réglages réellement appliqués : pas de motivation si le personnage n'a pas de discours.
function activeConfig() {
  return pack.motivates ? reminders.config : { ...reminders.config, motivation: { ...reminders.config.motivation, enabled: false } };
}

function loadReminders() {
  try {
    const saved = JSON.parse(fs.readFileSync(REMINDERS_FILE, 'utf8'));
    reminders = { config: { ...scheduler.defaultConfig(), ...saved.config }, runtime: saved.runtime ?? {} };
  } catch {}
  const now = Date.now();
  reminders.runtime = scheduler.catchUp(activeConfig(), scheduler.sync(activeConfig(), reminders.runtime, now), now);
  saveReminders();
}
function saveReminders() {
  writeJSON(REMINDERS_FILE, reminders);
}

// --- Fermer / rouvrir le personnage ---
// Fermé, il ne revient pas tout seul : les rappels attendent sa réouverture.
// L'application reste active, sinon le raccourci ne pourrait pas le rouvrir.
const SHORTCUTS = ['Control+Alt+C', 'Control+Alt+Shift+C']; // le second si le premier est déjà pris
let shortcut = null;
let closed = false;

function closeCompanion() {
  if (closed || !win) return;
  closed = true;
  win.hide();
  tray?.setContextMenu(buildMenu());
}
function openCompanion() {
  if (!win) return;
  if (closed) {
    closed = false;
    // Pauses et annonces manquées repartent de zéro ; les tâches manquées sont toutes rappelées.
    reminders.runtime = scheduler.catchUp(activeConfig(), reminders.runtime, Date.now(), { keepTasks: true });
    saveReminders();
    setTimeout(tick, 1500);
  }
  win.showInactive();
  tray?.setContextMenu(buildMenu());
}
function toggleCompanion() {
  if (closed) openCompanion();
  else closeCompanion();
}
function registerShortcut() {
  shortcut = SHORTCUTS.find((s) => globalShortcut.register(s, toggleCompanion)) ?? null;
  console.log(`[companion] raccourci : ${shortcut ?? 'aucun (déjà pris par une autre application)'}`);
}

function tick() {
  if (closed) return;
  const now = Date.now();
  const idle = powerMonitor.getSystemIdleTime();
  if (idle >= IDLE_RESET_S && !idleReset) {
    idleReset = true;
    reminders.runtime = scheduler.resetPause(activeConfig(), reminders.runtime, now);
    saveReminders();
  } else if (idle < IDLE_RESET_S) {
    idleReset = false;
  }
  for (const r of scheduler.due(activeConfig(), reminders.runtime, now)) {
    if (r.kind === 'motivation' && idle >= 60) continue; // personne devant l'écran : le discours attendra
    if (current?.key !== r.key && !queue.some((q) => q.key === r.key)) queue.push(r);
  }
  showNext();
}

function showNext() {
  if (closed || current || !queue.length || !win) return;
  current = queue.shift();
  // Trop haut pour que la bulle soit visible : on redescend juste ce qu'il faut.
  {
    const a = screen.getDisplayMatching(win.getBounds()).workArea;
    const [x, y] = win.getPosition();
    const need = yForBubble(a);
    if (y < need) win.setBounds({ x, y: need, width: win.getBounds().width, height: WIN_H });
  }
  if (!win.isVisible()) win.show();
  win.webContents.send('reminder:show', { ...current, hour: new Date().getHours() });
}

function fireTest() {
  openCompanion();
  queue.push({ key: 'test', kind: 'task', label: 'vérifier que la bulle fonctionne' });
  showNext();
}

function fireSpeech() {
  openCompanion();
  if (current?.kind === 'motivation' || queue.some((r) => r.kind === 'motivation')) return;
  queue.push({ key: 'motivation', kind: 'motivation', label: 'Motivation' });
  showNext();
}

function settings() {
  const st = readState();
  return { size: SIZES[st.size] ? st.size : 'medium', height: SIZES[st.size] ?? SIZES.medium, wander: st.wander !== false };
}
function pushSettings() {
  placeStrip(); // la taille change les limites verticales
  win?.webContents.send('settings', settings());
  tray?.setContextMenu(buildMenu());
}

// Journal de diagnostic (dev) : position de la fenêtre en DIP et en pixels physiques.
function logBounds(why) {
  if (!DEV_URL || !win) return;
  const b = win.getBounds();
  const phys = screen.dipToScreenRect(win, b);
  const d = screen.getDisplayMatching(b);
  console.log(`[geom] ${why} win=${JSON.stringify(b)} phys=${JSON.stringify(phys)} workArea=${JSON.stringify(d.workArea)} bounds=${JSON.stringify(d.bounds)}`);
}

function placeStrip() {
  if (!win) return;
  const b = stripBounds();
  win.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height });
  logBounds('placeStrip');
}

function buildMenu() {
  const st = settings();
  const size = (key, label) => ({ label, type: 'radio', checked: st.size === key, click: () => { writeState({ size: key }); pushSettings(); } });
  return Menu.buildFromTemplate([
    { label: 'Rappels…', click: openSettings },
    { label: 'Tester un rappel', click: fireTest },
    ...(pack.motivates ? [{ label: 'Un discours !', click: fireSpeech }] : []),
    { type: 'separator' },
    // Raccourci seulement affiché ici : c'est globalShortcut qui l'écoute.
    { label: closed ? 'Ouvrir le personnage' : 'Fermer le personnage', ...(shortcut && { accelerator: shortcut, registerAccelerator: false }), click: toggleCompanion },
    { label: 'Personnage', submenu: packs.map((p) => ({ label: p.name, type: 'radio', checked: p.id === pack.id, click: () => switchPack(p.id) })) },
    { label: 'Taille', submenu: [size('small', 'Petite'), size('medium', 'Moyenne'), size('large', 'Grande')] },
    { label: 'Se promener', type: 'checkbox', checked: st.wander, click: (item) => { writeState({ wander: item.checked }); pushSettings(); } },
    { label: 'Replacer en bas à droite', click: () => {
      const d = screen.getPrimaryDisplay();
      writeState({ displayId: d.id, y: d.workArea.y + d.workArea.height - WIN_H, cx: null });
      placeStrip();
      win.webContents.send('place:reset');
    } },
    { label: 'Lancer au démarrage de Windows', type: 'checkbox', checked: startsWithWindows(), click: (item) => setStartsWithWindows(item.checked) },
    { type: 'separator' },
    { label: 'Quitter l’application', role: 'quit' },
  ]);
}

function trayIcon() {
  const file = pack.manifest.icon ? path.join(pack.dir, pack.manifest.icon) : path.join(ROOT, 'build', 'tray.png');
  return nativeImage.createFromPath(file).resize({ width: 16, height: 16 });
}
function refreshTray() {
  tray?.setImage(trayIcon());
  tray?.setToolTip(`${pack.name} — compagnon de bureau`);
  tray?.setContextMenu(buildMenu());
}
function createTray() {
  tray = new Tray(trayIcon());
  refreshTray();
}

// --- IPC ---
// L'identifiant fait partie de l'adresse : deux packs ont chacun leur idle.png, et le
// cache de la page ne doit pas les confondre.
ipcMain.handle('pack:get', () => ({ ...pack.manifest, baseUrl: `pack://local/${encodeURIComponent(pack.id)}/` }));

ipcMain.handle('settings:get', () => settings());

ipcMain.on('reminder:answer', (_e, { key, action }) => {
  if (!current || current.key !== key) return;
  if (key !== 'test') {
    reminders.runtime = scheduler.ack(activeConfig(), reminders.runtime, key, action, Date.now());
    saveReminders();
  }
  current = null;
  setTimeout(showNext, 2500); // laisser la réponse du personnage s'afficher
});

ipcMain.handle('reminders:get', () => reminders.config);
ipcMain.handle('reminders:save', (_e, config) => {
  reminders.config = config;
  reminders.runtime = scheduler.sync(activeConfig(), reminders.runtime, Date.now());
  saveReminders();
  return reminders.config;
});
// Position horizontale du personnage dans la bande (gérée par la page).
ipcMain.handle('place:get', () => readState().cx ?? null);
ipcMain.on('place:save', (_e, cx) => writeState({ cx: Math.round(cx) }));

ipcMain.on('mouse:over-character', (_e, over) => {
  if (!win) return;
  if (over) win.setIgnoreMouseEvents(false);
  else win.setIgnoreMouseEvents(true, { forward: true });
});

// Déplacement à la souris : la page gère l'horizontale, la fenêtre ne bouge qu'en hauteur.
let drag = null;
ipcMain.on('drag:start', (_e, { screenY }) => {
  drag = { screenY, wy: win.getPosition()[1] };
});
ipcMain.on('drag:move', (_e, { screenY }) => {
  if (!drag) return;
  const a = screen.getDisplayMatching(win.getBounds()).workArea;
  const r = yRange(a);
  const y = Math.max(r.min, Math.min(r.max, Math.round(drag.wy + screenY - drag.screenY)));
  // setBounds plutôt que setPosition : à 125 % / 150 %, setPosition fait grandir la
  // fenêtre de quelques pixels à chaque appel (bogue Electron), jusqu'à couvrir la barre des tâches.
  const { x, width } = win.getBounds();
  win.setBounds({ x, y, width, height: WIN_H });
});
ipcMain.on('drag:end', () => {
  if (!drag) return;
  drag = null;
  logBounds('drag:end');
  writeState({ y: win.getPosition()[1] });
});

app.on('second-instance', openCompanion);
app.on('will-quit', () => globalShortcut.unregisterAll());

app.whenReady().then(() => {
  protocol.handle('pack', async (request) => {
    const full = resolvePackFile(packs, new URL(request.url).pathname);
    if (!full) return new Response('Interdit', { status: 403 });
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
  registerShortcut();
  createTray();
  loadReminders();
  setInterval(tick, TICK_MS);
  win.webContents.once('did-finish-load', () => setTimeout(tick, 3000));
  screen.on('display-metrics-changed', (_e, d, changed) => {
    if (DEV_URL) console.log(`[geom] display-metrics-changed ${JSON.stringify(changed)} workArea=${JSON.stringify(d.workArea)}`);
    placeStrip();
  });
  win.webContents.once('did-finish-load', () => {
    placeStrip(); // recaler avec la hauteur réelle de la fenêtre
    logBounds('load');
  });
  screen.on('display-removed', placeStrip);
  powerMonitor.on('resume', () => {
    reminders.runtime = scheduler.catchUp(activeConfig(), reminders.runtime, Date.now(), { keepTasks: closed });
    saveReminders();
  });
  powerMonitor.on('unlock-screen', () => {
    reminders.runtime = scheduler.resetPause(activeConfig(), reminders.runtime, Date.now());
    saveReminders();
  });
  console.log(`[companion] pack : ${pack.id} (${pack.dir}), motivation : ${pack.motivates}`);
});

app.on('window-all-closed', () => app.quit());
