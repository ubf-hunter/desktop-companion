import { useEffect, useRef, useState } from 'react';
import { api } from './companion.js';

const DISPLAY_HEIGHT = 300; // hauteur affichée du personnage, en pixels
const ALPHA_HIT = 40; // opacité minimale pour considérer qu'on touche le personnage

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

export default function Character({ pack }) {
  const url = (key) => pack.baseUrl + pack.frames[key];
  const canBlink = Boolean(pack.frames.idle_blink);
  const [blinking, setBlinking] = useState(false);
  const [dragging, setDragging] = useState(false);
  const imgRef = useRef(null);
  const maskRef = useRef(null);
  const overRef = useRef(false);
  const dragRef = useRef(false);

  useEffect(() => {
    loadAlphaMask(url('idle')).then((m) => (maskRef.current = m)).catch(console.error);
  }, [pack]);

  // Clignement à intervalle irrégulier, parfois double, comme un vrai regard.
  useEffect(() => {
    if (!canBlink) return;
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    const blinkOnce = (then) => {
      setBlinking(true);
      later(() => { setBlinking(false); then?.(); }, 120);
    };
    const schedule = () =>
      later(() => {
        blinkOnce(() => (Math.random() < 0.2 ? later(() => blinkOnce(schedule), 160) : schedule()));
      }, 2500 + Math.random() * 4500);
    schedule();
    return () => timers.forEach(clearTimeout);
  }, [pack]);

  // Survol au pixel près + déplacement à la souris.
  useEffect(() => {
    const isOver = (e) => {
      const m = maskRef.current;
      const el = imgRef.current;
      if (!m || !el) return false;
      const r = el.getBoundingClientRect();
      const x = Math.floor(((e.clientX - r.left) / r.width) * m.w);
      const y = Math.floor(((e.clientY - r.top) / r.height) * m.h);
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) return false;
      return m.data[(y * m.w + x) * 4 + 3] > ALPHA_HIT;
    };
    const setOver = (over) => {
      if (over === overRef.current) return;
      overRef.current = over;
      api.setOverCharacter(over);
    };
    const onMove = (e) => {
      if (dragRef.current) return api.dragMove({ screenX: e.screenX, screenY: e.screenY });
      setOver(isOver(e));
    };
    const onDown = (e) => {
      if (e.button !== 0 || !overRef.current) return;
      dragRef.current = true;
      setDragging(true);
      api.dragStart({ screenX: e.screenX, screenY: e.screenY });
    };
    const onUp = () => {
      if (!dragRef.current) return;
      dragRef.current = false;
      setDragging(false);
      api.dragEnd();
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
  }, []);

  return (
    <div className={`stage${dragging ? ' dragging' : ''}`}>
      <div className="breath">
        <img ref={imgRef} className="frame" src={url('idle')} alt={pack.name} style={{ height: DISPLAY_HEIGHT }} draggable={false} />
        {canBlink && (
          <img className="frame overlay" src={url('idle_blink')} alt="" style={{ height: DISPLAY_HEIGHT, opacity: blinking ? 1 : 0 }} draggable={false} />
        )}
      </div>
    </div>
  );
}
