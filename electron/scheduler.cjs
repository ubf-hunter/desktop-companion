// Planificateur de rappels : logique pure, sans Electron ni minuteur.
// Le processus principal l'appelle toutes les 30 s avec l'heure courante.
//
// config  : ce que l'utilisateur règle (pauses, heure, habitudes, tâches).
// runtime : ce que le programme mémorise ({ nextAt: { clé: horodatage }, done: { idTâche: true } }).
// Clés : 'pause', 'hourly', 'motivation', 'habit:<id>', 'task:<id>'.

const MIN = 60_000;
const TASK_GRACE = 30 * MIN; // une tâche manquée de moins de 30 min est encore rappelée

/** Prochaine heure pile après `now` comprise dans [from, to]. */
function nextHour(now, from = 8, to = 20) {
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  for (let i = 0; i < 48; i++) {
    d.setHours(d.getHours() + 1);
    if (d.getHours() >= from && d.getHours() <= to) return d.getTime();
  }
  return null;
}

/** Liste des rappels actifs décrits par la configuration. */
function entries(config) {
  const list = [];
  if (config.pause?.enabled) list.push({ key: 'pause', kind: 'pause', label: 'Pause', everyMin: config.pause.everyMin });
  if (config.hourly?.enabled) list.push({ key: 'hourly', kind: 'hourly', label: 'Heure' });
  if (config.motivation?.enabled) list.push({ key: 'motivation', kind: 'motivation', label: 'Motivation', everyMin: config.motivation.everyMin });
  for (const h of config.habits ?? []) {
    if (h.enabled !== false) list.push({ key: `habit:${h.id}`, kind: 'habit', label: h.label, everyMin: h.everyMin });
  }
  for (const t of config.tasks ?? []) {
    list.push({ key: `task:${t.id}`, kind: 'task', label: t.label, at: t.at, id: t.id });
  }
  return list;
}

function firstOccurrence(config, e, now) {
  if (e.kind === 'hourly') return nextHour(now, config.hourly.from, config.hourly.to);
  if (e.kind === 'task') return e.at;
  return now + e.everyMin * MIN;
}

/** Aligne le runtime sur la configuration : ajoute les nouveaux rappels, retire les supprimés. */
function sync(config, runtime = {}, now) {
  const prev = runtime.nextAt ?? {};
  const done = { ...(runtime.done ?? {}) };
  const nextAt = {};
  for (const e of entries(config)) {
    if (e.kind === 'task' && done[e.id]) continue;
    // Une tâche dont l'heure a été modifiée repart de sa nouvelle heure.
    const keep = prev[e.key] != null && !(e.kind === 'task' && runtime.taskAt?.[e.id] !== e.at);
    nextAt[e.key] = keep ? prev[e.key] : firstOccurrence(config, e, now);
  }
  const taskAt = Object.fromEntries((config.tasks ?? []).map((t) => [t.id, t.at]));
  return { nextAt, done, taskAt };
}

/**
 * Au démarrage ou au réveil du PC : on ne rattrape que les tâches manquées de peu.
 * `keepTasks` : garder toutes les tâches (personnage fermé puis rouvert), même anciennes.
 */
function catchUp(config, runtime, now, { keepTasks = false } = {}) {
  const nextAt = { ...runtime.nextAt };
  const done = { ...runtime.done };
  for (const e of entries(config)) {
    const t = nextAt[e.key];
    if (t == null || t > now) continue;
    if (e.kind === 'task') {
      if (!keepTasks && now - t > TASK_GRACE) {
        delete nextAt[e.key];
        done[e.id] = true; // trop tard : on ne la rappelle plus
      }
    } else if (now - t > MIN) {
      nextAt[e.key] = e.kind === 'hourly' ? nextHour(now, config.hourly.from, config.hourly.to) : now + e.everyMin * MIN;
    }
  }
  return { ...runtime, nextAt, done };
}

/** Rappels arrivés à échéance, du plus ancien au plus récent. */
function due(config, runtime, now) {
  return entries(config)
    .filter((e) => runtime.nextAt?.[e.key] != null && runtime.nextAt[e.key] <= now)
    .sort((a, b) => runtime.nextAt[a.key] - runtime.nextAt[b.key])
    .map((e) => ({ key: e.key, kind: e.kind, label: e.label, at: runtime.nextAt[e.key] }));
}

/** Réponse de l'utilisateur : 'done' (Fait) ou 'later' (Plus tard). */
function ack(config, runtime, key, action, now) {
  const e = entries(config).find((x) => x.key === key);
  const nextAt = { ...runtime.nextAt };
  const done = { ...runtime.done };
  if (!e) {
    delete nextAt[key];
  } else if (action === 'later') {
    nextAt[key] = now + (config.snoozeMin ?? 10) * MIN;
  } else if (e.kind === 'task') {
    delete nextAt[key];
    done[e.id] = true;
  } else if (e.kind === 'hourly') {
    nextAt[key] = nextHour(now, config.hourly.from, config.hourly.to);
  } else {
    nextAt[key] = now + e.everyMin * MIN;
  }
  return { ...runtime, nextAt, done };
}

/** L'utilisateur s'est absenté : sa pause est déjà faite, le minuteur repart de zéro. */
function resetPause(config, runtime, now) {
  if (!config.pause?.enabled) return runtime;
  return { ...runtime, nextAt: { ...runtime.nextAt, pause: now + config.pause.everyMin * MIN } };
}

function defaultConfig() {
  return {
    pause: { enabled: true, everyMin: 50 },
    hourly: { enabled: true, from: 8, to: 20 },
    motivation: { enabled: true, everyMin: 45 },
    habits: [{ id: 'eau', label: "Boire un verre d'eau", everyMin: 120, enabled: true }],
    tasks: [],
    snoozeMin: 10,
  };
}

module.exports = { nextHour, sync, catchUp, due, ack, resetPause, defaultConfig };
