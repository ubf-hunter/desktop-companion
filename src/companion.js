// Accès au processus principal. Dans un simple navigateur (aperçu pendant le
// développement), on bascule sur une version factice qui lit les fichiers via Vite.

const noop = () => {};

async function browserPack() {
  for (const base of ['/assets-private/frieren/', '/characters/placeholder/']) {
    const res = await fetch(`${base}manifest.json`).catch(() => null);
    if (res?.ok && res.headers.get('content-type')?.includes('json')) return { ...(await res.json()), baseUrl: base };
  }
  throw new Error('Aucun pack de personnage trouvé');
}

export const api = window.companion
  ? {
      getPack: async () => ({ ...(await window.companion.getPack()), baseUrl: 'pack://local/' }),
      setOverCharacter: window.companion.setOverCharacter,
      dragStart: window.companion.dragStart,
      dragMove: window.companion.dragMove,
      dragEnd: window.companion.dragEnd,
    }
  : { getPack: browserPack, setOverCharacter: noop, dragStart: noop, dragMove: noop, dragEnd: noop };
