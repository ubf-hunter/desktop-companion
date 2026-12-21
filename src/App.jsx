import { useEffect, useState } from 'react';
import { api } from './companion.js';
import Character from './Character.jsx';

export default function App() {
  const [pack, setPack] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.getPack().then(setPack).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!pack) return null;
  return <Character pack={pack} />;
}
