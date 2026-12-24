// Accès au processus principal. Dans un simple navigateur (aperçu pendant le
// développement), on bascule sur une version factice qui lit les fichiers via Vite.

const noop = () => {};

const DEFAULT_REMINDERS = {
  pause: { enabled: true, everyMin: 50 },
  hourly: { enabled: true, from: 8, to: 20 },
  motivation: { enabled: true, everyMin: 45 },
  habits: [{ id: 'eau', label: "Boire un verre d'eau", everyMin: 120, enabled: true }],
  tasks: [],
  snoozeMin: 10,
};

async function browserPack() {
  // Aperçu navigateur : ?pack=helion choisit un pack privé, ?pack=placeholder la démo.
  const wanted = new URLSearchParams(location.search).get('pack');
  const first = wanted ? [`/assets-private/${wanted}/`, `/characters/${wanted}/`] : [];
  for (const base of [...first, '/assets-private/frieren/', '/characters/placeholder/']) {
    const res = await fetch(`${base}manifest.json`).catch(() => null);
    if (res?.ok && res.headers.get('content-type')?.includes('json')) return { ...(await res.json()), baseUrl: base };
  }
  throw new Error('Aucun pack de personnage trouvé');
}

export const api = window.companion
  ? {
      getPack: window.companion.getPack,
      getSettings: window.companion.getSettings,
      onSettings: window.companion.onSettings,
      getPlace: window.companion.getPlace,
      savePlace: window.companion.savePlace,
      onPlaceReset: window.companion.onPlaceReset,
      onReminder: window.companion.onReminder,
      answerReminder: window.companion.answerReminder,
      getReminders: window.companion.getReminders,
      saveReminders: window.companion.saveReminders,
      setOverCharacter: window.companion.setOverCharacter,
      dragStart: window.companion.dragStart,
      dragMove: window.companion.dragMove,
      dragEnd: window.companion.dragEnd,
    }
  : {
      getPack: browserPack,
      getSettings: async () => ({ size: 'medium', height: 90, wander: true }),
      onSettings: noop,
      // Dans le navigateur, la fenêtre ne bouge pas : on simule seulement la durée.
      getPlace: async () => null,
      savePlace: noop,
      onPlaceReset: noop,
      // Aperçu navigateur : window.__fireReminder('pause') simule un rappel.
      onReminder: (fn) => {
        window.__fireReminder = (kind = 'pause', label = 'Pause') =>
          fn({ key: 'test', kind, label, hour: new Date().getHours() });
      },
      answerReminder: (key, action) => console.info('[aperçu] réponse', key, action),
      getReminders: async () => JSON.parse(localStorage.getItem('reminders') ?? 'null') ?? DEFAULT_REMINDERS,
      saveReminders: async (config) => (localStorage.setItem('reminders', JSON.stringify(config)), config),
      setOverCharacter: noop, dragStart: noop, dragMove: noop, dragEnd: noop };
