import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const s = require('../electron/scheduler.cjs');

const MIN = 60_000;
const at = (h, m = 0, day = 21) => new Date(2026, 11, day, h, m).getTime();
const config = (over = {}) => ({
  pause: { enabled: true, everyMin: 50 },
  hourly: { enabled: true, from: 8, to: 20 },
  habits: [{ id: 'eau', label: "Boire de l'eau", everyMin: 120, enabled: true }],
  tasks: [],
  snoozeMin: 10,
  ...over,
});

test("l'heure suivante respecte la plage active", () => {
  assert.equal(s.nextHour(at(9, 30), 8, 20), at(10));
  assert.equal(s.nextHour(at(20, 30), 8, 20), at(8, 0, 22));
  assert.equal(s.nextHour(at(6, 10), 8, 20), at(8));
});

test('une pause tombe après son intervalle, pas avant', () => {
  const c = config({ hourly: { enabled: false }, habits: [] });
  const rt = s.sync(c, {}, at(9));
  assert.deepEqual(s.due(c, rt, at(9, 49)), []);
  assert.deepEqual(s.due(c, rt, at(9, 50)).map((r) => r.key), ['pause']);
});

test('« Fait » replanifie la pause, « Plus tard » la repousse de 10 min', () => {
  const c = config({ hourly: { enabled: false }, habits: [] });
  let rt = s.sync(c, {}, at(9));
  rt = s.ack(c, rt, 'pause', 'later', at(9, 50));
  assert.equal(rt.nextAt.pause, at(10));
  rt = s.ack(c, rt, 'pause', 'done', at(10));
  assert.equal(rt.nextAt.pause, at(10, 50));
});

test('une tâche tombe à son heure puis disparaît une fois faite', () => {
  const c = config({ pause: { enabled: false }, hourly: { enabled: false }, habits: [], tasks: [{ id: 't1', label: 'Appeler Paul', at: at(15) }] });
  let rt = s.sync(c, {}, at(14));
  assert.deepEqual(s.due(c, rt, at(15)).map((r) => r.label), ['Appeler Paul']);
  rt = s.ack(c, rt, 'task:t1', 'done', at(15));
  assert.deepEqual(s.due(c, rt, at(16)), []);
  assert.equal(rt.done.t1, true);
});

test('au démarrage : tâche manquée de peu rappelée, manquée depuis longtemps ignorée', () => {
  const c = config({
    pause: { enabled: false }, hourly: { enabled: false }, habits: [],
    tasks: [{ id: 'recent', label: 'A', at: at(14, 50) }, { id: 'vieille', label: 'B', at: at(13) }],
  });
  const rt = s.catchUp(c, s.sync(c, {}, at(12)), at(15));
  assert.deepEqual(s.due(c, rt, at(15)).map((r) => r.key), ['task:recent']);
});

test('au réveil du PC : pause et annonce horaire manquées ne sont pas rattrapées', () => {
  const c = config({ habits: [] });
  let rt = s.sync(c, {}, at(9));
  rt = s.catchUp(c, rt, at(13, 20));
  assert.deepEqual(s.due(c, rt, at(13, 20)), []);
  assert.equal(rt.nextAt.hourly, at(14));
  assert.equal(rt.nextAt.pause, at(14, 10));
});

test("après une absence, le minuteur de pause repart de zéro", () => {
  const c = config({ hourly: { enabled: false }, habits: [] });
  let rt = s.sync(c, {}, at(9));
  rt = s.resetPause(c, rt, at(9, 40));
  assert.equal(rt.nextAt.pause, at(10, 30));
});

test('un rappel désactivé ou supprimé ne tombe jamais', () => {
  let c = config({ hourly: { enabled: false } });
  let rt = s.sync(c, {}, at(9));
  c = config({ hourly: { enabled: false }, pause: { enabled: false, everyMin: 50 }, habits: [] });
  rt = s.sync(c, rt, at(9));
  assert.deepEqual(s.due(c, rt, at(23)), []);
  assert.equal(rt.nextAt['habit:eau'], undefined);
});

test("l'habitude porte son libellé", () => {
  const c = config({ pause: { enabled: false }, hourly: { enabled: false } });
  const rt = s.sync(c, {}, at(9));
  const [r] = s.due(c, rt, at(11));
  assert.equal(r.kind, 'habit');
  assert.equal(r.label, "Boire de l'eau");
});

test('la motivation tombe à son intervalle et repart après « done »', () => {
  const c = config({ pause: { enabled: false }, hourly: { enabled: false }, habits: [], motivation: { enabled: true, everyMin: 45 } });
  let rt = s.sync(c, {}, at(9));
  assert.deepEqual(s.due(c, rt, at(9, 44)), []);
  assert.deepEqual(s.due(c, rt, at(9, 45)).map((r) => r.kind), ['motivation']);
  rt = s.ack(c, rt, 'motivation', 'done', at(9, 45));
  assert.equal(rt.nextAt.motivation, at(10, 30));
});

test('la motivation désactivée est retirée du planning', () => {
  const on = config({ motivation: { enabled: true, everyMin: 45 } });
  const off = { ...on, motivation: { enabled: false, everyMin: 45 } };
  const rt = s.sync(off, s.sync(on, {}, at(9)), at(9, 10));
  assert.equal(rt.nextAt.motivation, undefined);
  assert.equal(rt.nextAt.pause, at(9, 50), 'les autres rappels gardent leur heure');
});

test('personnage rouvert : les tâches manquées sont gardées, pas les pauses ni les heures', () => {
  const c = config({ habits: [], tasks: [{ id: 'vieille', label: 'Appeler', at: at(10) }] });
  const rt = s.catchUp(c, s.sync(c, {}, at(9)), at(15), { keepTasks: true });
  assert.deepEqual(s.due(c, rt, at(15)).map((r) => r.key), ['task:vieille']);
});
