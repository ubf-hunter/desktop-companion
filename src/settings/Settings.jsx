import { useEffect, useState } from 'react';
import { api } from '../companion.js';

const newId = () => Math.random().toString(36).slice(2, 9);
const toLocalInput = (ts) => {
  const d = new Date(ts);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const formatDate = (ts) =>
  new Date(ts).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Toggle({ checked, onChange, label }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function NumberField({ value, onChange, min, max, suffix }) {
  return (
    <span className="number">
      <input type="number" min={min} max={max} value={value} onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || min)))} />
      {suffix}
    </span>
  );
}

export default function Settings() {
  const [config, setConfig] = useState(null);
  const [saved, setSaved] = useState(false);
  const [task, setTask] = useState({ label: '', at: toLocalInput(Date.now() + 60 * 60 * 1000) });

  useEffect(() => {
    api.getReminders().then(setConfig);
  }, []);

  if (!config) return null;

  const update = (patch) => {
    setConfig({ ...config, ...patch });
    setSaved(false);
  };
  const updateHabit = (id, patch) => update({ habits: config.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)) });

  const addTask = (e) => {
    e.preventDefault();
    if (!task.label.trim()) return;
    update({ tasks: [...config.tasks, { id: newId(), label: task.label.trim(), at: new Date(task.at).getTime() }] });
    setTask({ ...task, label: '' });
  };

  const save = async () => {
    setConfig(await api.saveReminders(config));
    setSaved(true);
  };

  const upcoming = [...config.tasks].sort((a, b) => a.at - b.at);

  return (
    <main>
      <h1>Rappels</h1>

      <section>
        <h2>Pauses</h2>
        <Toggle checked={config.pause.enabled} onChange={(enabled) => update({ pause: { ...config.pause, enabled } })} label="Me rappeler de faire une pause" />
        <p className="row">
          Toutes les <NumberField value={config.pause.everyMin} min={10} max={240} suffix="min" onChange={(everyMin) => update({ pause: { ...config.pause, everyMin } })} />
        </p>
        <p className="hint">Le minuteur repart de zéro quand tu t'absentes plus de 5 minutes.</p>
      </section>

      <section>
        <h2>Annonce de l'heure</h2>
        <Toggle checked={config.hourly.enabled} onChange={(enabled) => update({ hourly: { ...config.hourly, enabled } })} label="Annoncer chaque heure pile" />
        <p className="row">
          De <NumberField value={config.hourly.from} min={0} max={23} suffix="h" onChange={(from) => update({ hourly: { ...config.hourly, from } })} /> à{' '}
          <NumberField value={config.hourly.to} min={0} max={23} suffix="h" onChange={(to) => update({ hourly: { ...config.hourly, to } })} />
        </p>
      </section>

      <section>
        <h2>Motivation</h2>
        <Toggle checked={config.motivation.enabled} onChange={(enabled) => update({ motivation: { ...config.motivation, enabled } })} label="Me lancer des discours de motivation" />
        <p className="row">
          Toutes les <NumberField value={config.motivation.everyMin} min={5} max={480} suffix="min" onChange={(everyMin) => update({ motivation: { ...config.motivation, everyMin } })} />
        </p>
        <p className="hint">Seulement avec un personnage qui a des discours, comme Hélion.</p>
      </section>

      <section>
        <h2>Habitudes</h2>
        {config.habits.map((h) => (
          <div className="habit" key={h.id}>
            <input type="checkbox" checked={h.enabled !== false} onChange={(e) => updateHabit(h.id, { enabled: e.target.checked })} aria-label="Activer" />
            <input type="text" value={h.label} onChange={(e) => updateHabit(h.id, { label: e.target.value })} />
            <NumberField value={h.everyMin} min={10} max={1440} suffix="min" onChange={(everyMin) => updateHabit(h.id, { everyMin })} />
            <button type="button" className="icon" onClick={() => update({ habits: config.habits.filter((x) => x.id !== h.id) })} aria-label="Supprimer">
              ✕
            </button>
          </div>
        ))}
        <button type="button" onClick={() => update({ habits: [...config.habits, { id: newId(), label: 'Nouvelle habitude', everyMin: 60, enabled: true }] })}>
          + Ajouter une habitude
        </button>
      </section>

      <section>
        <h2>Tâches à heure fixe</h2>
        <form className="task-form" onSubmit={addTask}>
          <input type="text" placeholder="Ex. : appeler le fournisseur" value={task.label} onChange={(e) => setTask({ ...task, label: e.target.value })} />
          <input type="datetime-local" value={task.at} onChange={(e) => setTask({ ...task, at: e.target.value })} />
          <button type="submit">Ajouter</button>
        </form>
        {upcoming.length === 0 && <p className="hint">Aucune tâche prévue.</p>}
        <ul className="tasks">
          {upcoming.map((t) => (
            <li key={t.id} className={t.at < Date.now() ? 'past' : ''}>
              <span className="when">{formatDate(t.at)}</span>
              <span className="label">{t.label}</span>
              <button type="button" className="icon" onClick={() => update({ tasks: config.tasks.filter((x) => x.id !== t.id) })} aria-label="Supprimer">
                ✕
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>« Plus tard »</h2>
        <p className="row">
          Me le rappeler de nouveau après <NumberField value={config.snoozeMin} min={1} max={120} suffix="min" onChange={(snoozeMin) => update({ snoozeMin })} />
        </p>
      </section>

      <footer>
        {saved && <span className="saved">Enregistré ✓</span>}
        <button type="button" className="primary" onClick={save}>
          Enregistrer
        </button>
      </footer>
    </main>
  );
}
