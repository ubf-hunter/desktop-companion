import { useEffect, useRef, useState } from 'react';
import { api } from './companion.js';
import { playChime } from './chime.js';
import { pickLine, pickSpeech, readingMs } from './lines.js';
import Bubble from './Bubble.jsx';
import Sparkles from './Sparkles.jsx';

const ALPHA_HIT = 40; // opacité minimale pour considérer qu'on touche le personnage
const DOZE_AFTER_MS = 2 * 60 * 1000; // sans survol pendant 2 min, elle s'endort
const ACTION_EVERY = [6000, 14000]; // intervalle entre deux mouvements spontanés
const WALK_SPEED = 0.09; // px par ms en lévitation (~90 px/s)
const MARGIN = 20; // distance minimale au bord de l'écran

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
export default function Character({ pack, settings, lines }) {
  const has = (key) => Boolean(pack.frames[key]);
  const [pose, setPose] = useState('idle');
  const [motion, setMotion] = useState('none');
  const [flipped, setFlipped] = useState(false);
  const [lifted, setLifted] = useState(false); // en lévitation
  const [blinking, setBlinking] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [bubble, setBubble] = useState(null); // { text, withActions }
  const reminderRef = useRef(null); // rappel affiché en ce moment
  const speechRef = useRef(null); // discours en cours : { pages, i, timer }
  const lastSpeechRef = useRef(null);

  const imgRef = useRef(null);
  const moverRef = useRef(null); // porte la position horizontale
  const stageRef = useRef(null);
  const sparkRef = useRef(null); // étincelles magiques
  const swapRef = useRef(null); // petit tassement qui masque les changements de pose
  const xRef = useRef(null); // centre du personnage dans la bande, en px
  const walkRef = useRef(null); // animation de promenade en cours
  const swapTimer = useRef(null);
  const [bubbleShift, setBubbleShift] = useState(0);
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

  const width = (pack.width / pack.height) * settings.height;
  const widthRef = useRef(width);
  widthRef.current = width;

  // Changement de pose : l'image change au creux d'un léger tassement, ce qui
  // masque la différence entre deux dessins au lieu de les superposer en fondu.
  const show = (p) => {
    const next = has(p) ? p : 'idle';
    if (next === poseRef.current) return;
    poseRef.current = next;
    clearTimeout(swapTimer.current);
    const el = swapRef.current;
    if (!el?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return setPose(next);
    el.animate(
      [{ transform: 'scale(1, 1)' }, { transform: 'scale(1.035, 0.94)', offset: 0.45 }, { transform: 'scale(1, 1)' }],
      { duration: 220, easing: 'ease-in-out' },
    );
    swapTimer.current = setTimeout(() => setPose(next), 95);
  };

  // --- Position horizontale (dans la bande de la largeur de l'écran) ---------
  const clampX = (x) => {
    const half = widthRef.current / 2;
    return Math.max(half + MARGIN, Math.min(window.innerWidth - half - MARGIN, x));
  };
  const applyX = (x) => {
    xRef.current = clampX(x);
    if (moverRef.current) moverRef.current.style.transform = `translateX(${xRef.current - widthRef.current / 2}px)`;
    // Bulle : décalée pour ne jamais sortir de l'écran.
    const half = 118;
    const left = xRef.current - half;
    const right = xRef.current + half;
    setBubbleShift(left < 8 ? 8 - left : right > window.innerWidth - 8 ? window.innerWidth - 8 - right : 0);
  };
  const stopWalk = () => {
    const a = walkRef.current;
    if (!a) return;
    walkRef.current = null;
    const m = new DOMMatrix(getComputedStyle(moverRef.current).transform);
    a.cancel();
    applyX(m.m41 + widthRef.current / 2);
    api.savePlace(xRef.current);
  };

  useEffect(() => {
    api.getPlace().then((x) => applyX(x ?? window.innerWidth - widthRef.current / 2 - 40));
    api.onPlaceReset(() => {
      stopWalk();
      applyX(window.innerWidth - widthRef.current / 2 - 40);
    });
    const onResize = () => applyX(xRef.current ?? window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [pack]);
  // Changement de taille : garder le même centre.
  useEffect(() => {
    if (xRef.current != null) applyX(xRef.current);
  }, [width]);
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
      // Un rappel arrivé pendant l'action garde la main sur la pose.
      if (!reminderRef.current) {
        setMotion('none');
        if (poseRef.current !== 'sleep') show('idle');
        busyRef.current = false;
      }
    }
  }

  // Étincelles : 'head' (joie), 'ring' (rappel), 'feet' (traînée en vol).
  // Calculées dans la bande entière, pour que la traînée reste derrière elle en vol.
  function sparkle(kind) {
    const stage = stageRef.current, mover = moverRef.current;
    if (!stage || !mover || !sparkRef.current) return;
    const w = widthRef.current, h = settingsRef.current.height;
    const x = mover.getBoundingClientRect().left - stage.getBoundingClientRect().left + (pack.anchorX ?? 0.5) * w;
    const feet = 6 + (1 - (pack.groundY ?? 1)) * h;
    const opts = {
      head: { count: 6, y: feet + h * 0.7, spread: w * 0.5, rise: 28 },
      ring: { count: 9, y: feet + h * 0.5, spread: w * 0.75, rise: 34 },
      soft: { count: 3, y: feet + h * 0.75, spread: w * 0.4, rise: 18 },
      feet: { count: 1, y: feet + 10, spread: w * 0.18, rise: 16 },
    }[kind];
    sparkRef.current.burst({ x, ...opts });
  }

  // Traînée d'étincelles sous les pieds pendant la lévitation.
  useEffect(() => {
    if (!lifted) return;
    const t = setInterval(() => sparkle('feet'), 240);
    return () => clearInterval(t);
  }, [lifted]);

  const actions = {
    sway: async () => {
      setMotion('sway');
      await wait(3200);
    },
    content: async () => {
      show('idle_content');
      sparkle('soft');
      await wait(rand(2500, 4000));
    },
    read: async () => {
      if (!has('read')) return actions.content();
      show('read');
      await wait(rand(5000, 9000));
    },
    doze: async () => {
      // Bâille, puis s'endort (elle reste endormie jusqu'au survol).
      if (has('yawn')) {
        show('yawn');
        await wait(1700);
      }
      show('sleep');
    },
    hop: async () => {
      show('happy');
      setMotion('hop');
      setTimeout(() => sparkle('head'), 380); // au sommet du saut
      await wait(1100);
    },
    wander: async () => {
      if (!settingsRef.current.wander || !has('float') || xRef.current == null) return actions.sway();
      const from = xRef.current;
      let dir = Math.random() < 0.5 ? -1 : 1;
      const dist = rand(140, 420);
      if (Math.abs(clampX(from + dir * dist) - from) < 80) dir = -dir; // trop près du bord : demi-tour
      const to = clampX(from + dir * dist);
      if (Math.abs(to - from) < 40) return actions.sway();

      // S'élève de face, puis se tourne vers sa direction (la pose de vol regarde à gauche).
      show(has('float_front') ? 'float_front' : 'float');
      setLifted(true);
      await wait(500);
      show('float');
      await wait(120);
      flip(to > from);

      const half = widthRef.current / 2;
      walkRef.current = moverRef.current.animate(
        [{ transform: `translateX(${from - half}px)` }, { transform: `translateX(${to - half}px)` }],
        { duration: Math.abs(to - from) / WALK_SPEED, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'forwards' },
      );
      try {
        await walkRef.current.finished;
        walkRef.current?.cancel();
        walkRef.current = null;
        applyX(to);
        api.savePlace(to);
      } catch {
        // promenade interrompue (rappel, déplacement à la souris)
      }
      // Se remet de face, puis redescend en douceur.
      if (has('float_front')) {
        show('float_front');
        await wait(100);
      }
      flip(false);
      setLifted(false);
      await wait(480);
    },
  };

  // --- Rappels ---------------------------------------------------------------
  useEffect(() => {
    api.onReminder(async (r) => {
      reminderRef.current = r;
      busyRef.current = true; // pas de mouvement spontané pendant un rappel
      stopWalk();
      setLifted(false);
      lastHoverRef.current = Date.now();
      flip(false);
      setMotion('none');
      playChime();
      show(has('alert') ? 'alert' : 'idle'); // se réveille ou sursaute
      sparkle('ring');
      if (r.kind === 'motivation') return startSpeech();
      setBubble({ text: pickLine(lines, r.kind, { label: r.label, hour: r.hour }), withActions: true });
      await wait(1400);
      // Puis un geste adapté : s'étirer pour une pause, saluer pour l'heure.
      const gesture = { pause: 'stretch', hourly: 'wave' }[r.kind];
      if (reminderRef.current === r) {
        show(gesture && has(gesture) ? gesture : 'idle');
        if (gesture) sparkle('soft');
      }
    });
  }, [pack]);

  // --- Discours de motivation : une bulle après l'autre, une pose par bulle ---
  const SPEECH_POSES = ['speech', 'point', 'sun_high', 'speech', 'point'];
  function startSpeech() {
    const pages = pickSpeech(lines, lastSpeechRef.current);
    lastSpeechRef.current = pages[0];
    speechRef.current = { pages, i: -1, timer: null };
    nextPage();
  }
  // Passe à la bulle suivante, au clic ou une fois le temps de lecture écoulé.
  function nextPage() {
    const s = speechRef.current;
    if (!s) return;
    clearTimeout(s.timer);
    s.i += 1;
    if (s.i >= s.pages.length) return endSpeech();
    const last = s.i === s.pages.length - 1;
    // Le final d'un vrai discours est triomphal ; une phrase seule reste posée.
    const wanted = s.pages.length === 1 ? ['sun_calm', 'speech'] : last ? ['triumph', 'happy'] : [SPEECH_POSES[s.i % SPEECH_POSES.length], 'wave'];
    show(wanted.find(has) ?? 'idle');
    if (last) sparkle('ring');
    setBubble({ text: s.pages[s.i], speech: true, last });
    s.timer = setTimeout(nextPage, readingMs(s.pages[s.i]));
  }
  function endSpeech() {
    const r = reminderRef.current;
    speechRef.current = null;
    reminderRef.current = null;
    setBubble(null);
    show('idle');
    busyRef.current = false;
    if (r) api.answerReminder(r.key, 'done');
  }
  useEffect(() => () => clearTimeout(speechRef.current?.timer), []);

  function answer(action) {
    const r = reminderRef.current;
    if (!r) return;
    api.answerReminder(r.key, action);
    setBubble({ text: pickLine(lines, action), withActions: false });
    if (action === 'done') {
      show(has('idle_content') ? 'idle_content' : 'idle');
      sparkle('head'); // bravo
    }
    else show('idle');
    setTimeout(() => {
      if (reminderRef.current !== r) return;
      reminderRef.current = null;
      setBubble(null);
      show('idle');
      busyRef.current = false;
    }, 2200);
  }

  // En développement : window.__act('wander') déclenche une action à la demande.
  if (import.meta.env.DEV) window.__act = (name) => run(actions[name]);

  // Mouvements spontanés.
  useEffect(() => {
    let timer;
    const tick = () => {
      timer = setTimeout(() => {
        if (poseRef.current === 'sleep' || reminderRef.current) return tick();
        if (Date.now() - lastHoverRef.current > DOZE_AFTER_MS && has('sleep')) {
          run(actions.doze);
          return tick();
        }
        const r = Math.random();
        const pick = r < 0.25 ? 'sway' : r < 0.45 ? 'content' : r < 0.7 ? 'wander' : r < 0.85 ? 'read' : r < 0.95 ? 'hop' : null;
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
      if (document.elementFromPoint(e.clientX, e.clientY)?.closest('.interactive')) return true; // bulle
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
          stopWalk();
          dragRef.current = true;
          downRef.current.startX = xRef.current;
          setDragging(true);
          api.dragStart(downRef.current);
        }
      }
      if (dragRef.current) {
        applyX(downRef.current.startX + e.screenX - downRef.current.screenX);
        return api.dragMove({ screenX: e.screenX, screenY: e.screenY });
      }
      setOver(isOver(e));
    };
    const onDown = (e) => {
      if (e.button !== 0 || !overRef.current || e.target.closest?.('.interactive')) return;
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
        api.savePlace(xRef.current);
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
  const anchorX = pack.anchorX ?? 0.5;
  const groundY = pack.groundY ?? 1;
  return (
    <div className={`stage${dragging ? ' dragging' : ''}`} ref={stageRef}>
      <Sparkles ref={sparkRef} />
      <div className="mover" ref={moverRef} style={{ width }}>
        {bubble && (
          <Bubble
            text={bubble.text}
            bottom={height + 22}
            shift={bubbleShift}
            doneLabel={bubble.speech ? (bubble.last ? 'Compris' : 'Suite') : 'Fait'}
            onDone={bubble.speech ? nextPage : bubble.withActions ? () => answer('done') : null}
            onLater={bubble.withActions ? () => answer('later') : null}
          />
        )}
        {/* Ombre au sol : reste au sol quand elle s'élève (rétrécit et pâlit). */}
        <div
          className={`shadow${lifted ? ' up' : ''} motion-${motion}`}
          style={{ left: `${anchorX * 100}%`, bottom: `${(1 - groundY) * height - Math.max(3, width * 0.05)}px`, width: width * 0.55, height: Math.max(5, width * 0.11) }}
        />
        <div className={`lift${lifted ? ' up' : ''}`}>
          <div className="bob">
            <div
              className="flip"
              style={{ transform: flipped ? 'scaleX(-1)' : undefined, transformOrigin: `${anchorX * 100}% 100%` }}
            >
              <div className={`actor motion-${motion}`}>
                <div className="swap" ref={swapRef}>
                  <div className={`breath${pose === 'sleep' ? ' slow' : ''}`}>
                    {Object.entries(pack.frames).map(([key, file], i) => {
                      const visible = key === 'idle_blink' ? pose === 'idle' && blinking : key === pose;
                      return (
                        <img
                          key={key}
                          ref={key === 'idle' ? imgRef : undefined}
                          className={`frame${i === 0 ? '' : ' overlay'}`}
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
          </div>
        </div>
      </div>
    </div>
  );
}
