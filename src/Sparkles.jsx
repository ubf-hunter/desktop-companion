import { useImperativeHandle, useRef, useState } from 'react';

// Petites étincelles magiques autour du personnage. Purement décoratives : elles
// ne captent pas la souris et disparaissent d'elles-mêmes.
const COLORS = ['#7fdcff', '#86efc6', '#ffe07a', '#c4b2ff']; // assez saturées pour un fond clair
const rand = (min, max) => min + Math.random() * (max - min);

/**
 * `ref.current.burst({ count, x, y, spread, rise })` lance des étincelles.
 * x, y : point de départ en px dans la zone du personnage (y mesuré depuis le bas).
 */
export default function Sparkles({ ref }) {
  const [items, setItems] = useState([]);
  const nextId = useRef(0);

  useImperativeHandle(ref, () => ({
    burst({ count = 5, x = 0, y = 0, spread = 20, rise = 30 } = {}) {
      const born = Array.from({ length: count }, () => {
        const size = rand(6, 11);
        return {
          id: nextId.current++,
          left: x + rand(-spread, spread) - size / 2,
          bottom: y + rand(-spread / 2, spread / 2),
          size,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          dx: rand(-12, 12),
          dy: -rand(rise * 0.6, rise),
          ms: rand(800, 1400),
          delay: rand(0, 220),
        };
      });
      setItems((list) => [...list.slice(-40), ...born]); // plafond : jamais plus de ~45 à l'écran
    },
  }));

  const remove = (id) => setItems((list) => list.filter((p) => p.id !== id));

  return (
    <div className="sparkles" aria-hidden="true">
      {items.map((p) => (
        <span
          key={p.id}
          className="spark"
          onAnimationEnd={() => remove(p.id)}
          style={{
            left: p.left,
            bottom: p.bottom,
            width: p.size,
            height: p.size,
            color: p.color,
            '--dx': `${p.dx}px`,
            '--dy': `${p.dy}px`,
            animationDuration: `${p.ms}ms`,
            animationDelay: `${p.delay}ms`,
          }}
        >
          <i />
        </span>
      ))}
    </div>
  );
}
