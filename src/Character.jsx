import { useEffect, useRef, useState } from 'react';
import { api } from './companion.js';

const ALPHA_HIT = 40; // opacité minimale pour considérer qu'on touche le personnage
const DOZE_AFTER_MS = 2 * 60 * 1000; // sans survol pendant 2 min, elle s'endort
const ACTION_EVERY = [6000, 14000]; // intervalle entre deux mouvements spontanés

/** Lit l'alpha d'une image pour savoir, au pixel près, si la souris est sur le personnage. */
function loadAlphaMask(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      resolve({ data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, w: canvas.width, h: canvas.height });
    };
    img.onerror = reject;
    img.src = src;
  });
}

const rand = (min, max) => min + Math.random() * (max - min);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Personnage animé. `pose` choisit l'image affichée, `motion` l'animation CSS
 * appliquée par-dessus (balancement, saut, lévitation…).
 */
export default function Character({ pack, settings }) {
  const has = (key) => Boolean(pack.frames[key]);
  const [pose, setPose] = useState('idle');
  const [motion, setMotion] = useState('none');
  const [flipped, setFlipped] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const [dragging, setDragging] = useState(false);

  const imgRef = useRef(null);
  const masksRef = useRef({});
  const poseRef = useRef('idle');
  const flippedRef = useRef(false);
  const busyRef = useRef(false); // une action est en cours
  const overRef = useRef(false);
  const dragRef = useRef(false);
  const downRef = useRef(null);
  const lastHoverRef = useRef(Date.now());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const show = (p) => {
    const next = has(p) ? p : 'idle';
    poseRef.current = next;
    setPose(next);
  };
  const flip = (f) => {
    flippedRef.current = f;
    setFlipped(f);
  };

  // Masques alpha de toutes les poses (même cadrage pour toutes).
  useEffect(() => {
    for (const [key, file] of Object.entries(pack.frames)) {
      loadAlphaMask(pack.baseUrl + file).then((m) => (masksRef.current[key] = m)).catch(console.error);
    }
  }, [pack]);

  // --- Actions ---------------------------------------------------------------
  async function run(action) {
    if (busyRef.current || dragRef.current) return;
    busyRef.current = true;
    try {
      await action();
    } finally {
      setMotion('none');
      if (poseRef.current !== 'sleep') show('idle');
      busyRef.current = false;
    }
  }

  const actions = {
    sway: async () => {
      setMotion('sway');
      await wait(3200);
    },
    content: async () => {
      show('idle_content');
      await wait(rand(2500, 4000));
    },
    hop: async () => {
      show('happy');
      setMotion('hop');
      await wait(1100);
    },
    wander: async () => {
      if (!settingsRef.current.wander || !has('float')) return actions.sway();
      const move = await api.wander();
      if (!move) return;
      // La pose de lévitation regarde vers la gauche : on la retourne pour aller à droite.
      flip(move.direction > 0);
      show('float');
      setMotion('float');
      await wait(move.duration + 150);
      flip(false);
    },
  };

  // Mouvements spontanés.
  useEffect(() => {
    let timer;
    const tick = () => {
      timer = setTimeout(() => {
        if (poseRef.current === 'sleep') return tick();
        if (Date.now() - lastHoverRef.current > DOZE_AFTER_MS && has('sleep')) {
          show('sleep');
          return tick();
        }
        const r = Math.random();
        const pick = r < 0.3 ? 'sway' : r < 0.55 ? 'content' : r < 0.85 ? 'wander' : r < 0.95 ? 'hop' : null;
        if (pick) run(actions[pick]);
        tick();
      }, rand(...ACTION_EVERY));
    };
    tick();
    return () => clearTimeout(timer);
  }, [pack]);

  // Clignement à intervalle irrégulier, parfois double — seulement en pose de repos.
  useEffect(() => {
    if (!has('idle_blink')) return;
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    const blinkOnce = (then) => {
      if (poseRef.current === 'idle') setBlinking(true);
      later(() => {
        setBlinking(false);
        then?.();
      }, 120);
    };
    const schedule = () =>
      later(() => blinkOnce(() => (Math.random() < 0.2 ? later(() => blinkOnce(schedule), 160) : schedule())), rand(2500, 7000));
    schedule();
    return () => timers.forEach(clearTimeout);
  }, [pack]);

  // --- Souris : survol au pixel près, clic, déplacement ----------------------
  useEffect(() => {
    const isOver = (e) => {
      const m = masksRef.current[poseRef.current] ?? masksRef.current.idle;
      const el = imgRef.current;
      if (!m || !el) return false;
      const r = el.getBoundingClientRect();
      let fx = (e.clientX - r.left) / r.width;
      if (flippedRef.current) fx = 1 - fx;
      const x = Math.floor(fx * m.w);
      const y = Math.floor(((e.clientY - r.top) / r.height) * m.h);
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) return false;
      return m.data[(y * m.w + x) * 4 + 3] > ALPHA_HIT;
    };
    const wake = () => {
      if (poseRef.current !== 'sleep') return;
      run(async () => {
        show(has('alert') ? 'alert' : 'idle');
        await wait(900);
      });
    };
    const setOver = (over) => {
      if (over) lastHoverRef.current = Date.now();
      if (over === overRef.current) return;
      overRef.current = over;
      api.setOverCharacter(over);
      if (over) wake();
    };
    const onMove = (e) => {
      if (downRef.current && !dragRef.current) {
        const moved = Math.hypot(e.screenX - downRef.current.screenX, e.screenY - downRef.current.screenY);
        if (moved > 4) {
          dragRef.current = true;
          setDragging(true);
          api.dragStart(downRef.current);
        }
      }
      if (dragRef.current) return api.dragMove({ screenX: e.screenX, screenY: e.screenY });
      setOver(isOver(e));
    };
    const onDown = (e) => {
      if (e.button !== 0 || !overRef.current) return;
      downRef.current = { screenX: e.screenX, screenY: e.screenY };
    };
    const onUp = () => {
      const wasDrag = dragRef.current;
      const wasDown = downRef.current;
      downRef.current = null;
      if (wasDrag) {
        dragRef.current = false;
        setDragging(false);
        api.dragEnd();
      } else if (wasDown) {
        run(actions.hop); // simple clic : petit saut de joie
      }
    };
    const onLeave = () => !dragRef.current && setOver(false);

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, [pack]);

  const height = settings.height;
  return (
    <div className={`stage${dragging ? ' dragging' : ''}`}>
      <div className="flip" style={{ transform: flipped ? 'scaleX(-1)' : undefined }}>
      <div className={`actor motion-${motion}`}>
        <div className={`breath${pose === 'sleep' ? ' slow' : ''}`}>
          {Object.entries(pack.frames).map(([key, file], i) => {
            const visible = key === 'idle_blink' ? pose === 'idle' && blinking : key === pose;
            return (
              <img
                key={key}
                ref={key === 'idle' ? imgRef : undefined}
                className={`frame${i === 0 ? '' : ' overlay'}${key === 'idle_blink' ? ' instant' : ''}`}
                src={pack.baseUrl + file}
                alt={key === 'idle' ? pack.name : ''}
                style={{ height, opacity: visible ? 1 : 0 }}
                draggable={false}
              />
            );
          })}
        </div>
      </div>
      </div>
    </div>
  );
}
