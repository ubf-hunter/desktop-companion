// Choix d'une réplique au hasard, avec remplacement de {label} et {h}.
const FALLBACK = {
  pause: ["C'est l'heure d'une pause."],
  hourly: ['Il est {h} h.'],
  habit: ['Rappel : {label}.'],
  task: ["C'est le moment : {label}."],
  done: ['Bien !'],
  later: ['Plus tard, alors.'],
};

export async function loadLines(pack) {
  if (!pack.lines) return FALLBACK;
  try {
    const res = await fetch(pack.baseUrl + pack.lines);
    return { ...FALLBACK, ...(await res.json()) };
  } catch {
    return FALLBACK;
  }
}

export function pickLine(lines, kind, { label = '', hour = 0 } = {}) {
  const list = lines[kind]?.length ? lines[kind] : FALLBACK[kind] ?? [''];
  const text = list[Math.floor(Math.random() * list.length)];
  return text.replaceAll('{label}', label.charAt(0).toLowerCase() + label.slice(1)).replaceAll('{h}', String(hour));
}

/**
 * Texte de motivation, en une ou plusieurs bulles : un discours entier une fois sur
 * trois, sinon une phrase seule. `last` (premier texte du tirage précédent) n'est
 * pas répété quand il y a le choix.
 */
export function pickSpeech(lines, last, random = Math.random) {
  const speeches = lines.discours ?? [];
  const singles = (lines.motivation ?? []).map((t) => [t]);
  let pool = speeches.length && (!singles.length || random() < 1 / 3) ? speeches : singles;
  const fresh = pool.filter((pages) => pages[0] !== last);
  if (fresh.length) pool = fresh;
  return pool[Math.floor(random() * pool.length)] ?? ['Tu peux le faire.'];
}

/** Durée d'affichage d'une bulle, selon la longueur du texte. */
export function readingMs(text) {
  return Math.max(2500, Math.min(12000, 1500 + text.length * 65));
}
