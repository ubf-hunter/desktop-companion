import { useEffect, useState } from 'react';
import { api } from './companion.js';
import Character from './Character.jsx';
import { loadLines } from './lines.js';

export default function App() {
  const [pack, setPack] = useState(null);
  const [settings, setSettings] = useState(null);
  const [lines, setLines] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([api.getPack(), api.getSettings()])
      .then(async ([p, s]) => {
        setLines(await loadLines(p));
        setPack(p);
        setSettings(s);
      })
      .catch((e) => setError(e.message));
    api.onSettings(setSettings);
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!pack || !settings) return null;
  return <Character pack={pack} settings={settings} lines={lines} />;
}
