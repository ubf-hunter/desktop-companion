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
