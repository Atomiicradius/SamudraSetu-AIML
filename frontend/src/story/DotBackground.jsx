import { useEffect, useRef } from 'react';
import { useReducedMotion } from './motion.js';

const GAP = 34;        // px between dots
const RADIUS = 150;    // cursor influence, px
const PUSH = 2.4;      // repulsion strength
const SPRING = 0.045;  // pull back to rest
const DAMP = 0.86;
const FRAME_MS = 1000 / 60;

const isTouch = () => typeof window !== 'undefined'
  && (('ontouchstart' in window) || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches));

// Fixed dot grid behind every page. Dots near the cursor are pushed away and
// brightened, then spring back. Runs only while something is moving, is capped
// at 60 fps, stops when the tab is hidden, and is not drawn on touch screens or
// under reduced motion.
export default function DotBackground() {
  const canvas = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = canvas.current;
    if (!el || reduced || isTouch() || typeof el.getContext !== 'function') return undefined;
    const ctx = el.getContext('2d');
    if (!ctx) return undefined;

    let w = 0; let h = 0; let dpr = 1;
    let cols = 0; let n = 0;
    let ox = new Float32Array(0); let oy = ox; let vx = ox; let vy = ox;
    const mouse = { x: -9999, y: -9999 };
    let raf = 0; let last = 0; let running = false;

    const layout = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
      el.style.width = `${w}px`; el.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / GAP) + 1;
      const rows = Math.ceil(h / GAP) + 1;
      n = cols * rows;
      ox = new Float32Array(n); oy = new Float32Array(n); vx = new Float32Array(n); vy = new Float32Array(n);
      draw();
    };

    // Returns true while any dot is still moving or the cursor is over the grid.
    const step = () => {
      let moving = false;
      for (let i = 0; i < n; i += 1) {
        const rx = (i % cols) * GAP; const ry = Math.floor(i / cols) * GAP;
        const dx = rx + ox[i] - mouse.x; const dy = ry + oy[i] - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < RADIUS * RADIUS) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / RADIUS) ** 2 * PUSH;
          vx[i] += (dx / d) * f; vy[i] += (dy / d) * f;
        }
        vx[i] += -ox[i] * SPRING; vy[i] += -oy[i] * SPRING;
        vx[i] *= DAMP; vy[i] *= DAMP;
        ox[i] += vx[i]; oy[i] += vy[i];
        if (Math.abs(ox[i]) > 0.02 || Math.abs(oy[i]) > 0.02 || Math.abs(vx[i]) > 0.02 || Math.abs(vy[i]) > 0.02) moving = true;
      }
      return moving;
    };

    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < n; i += 1) {
        const rx = (i % cols) * GAP; const ry = Math.floor(i / cols) * GAP;
        const x = rx + ox[i]; const y = ry + oy[i];
        const dx = x - mouse.x; const dy = y - mouse.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const near = d < RADIUS * 1.2 ? 1 - d / (RADIUS * 1.2) : 0;
        const disp = Math.min(1, Math.hypot(ox[i], oy[i]) / 22);
        ctx.fillStyle = `rgba(198,244,50,${(0.09 + near * 0.5 + disp * 0.25).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.1 + near * 1.3, 0, 6.2832);
        ctx.fill();
      }
    }

    const frame = (t) => {
      raf = 0;
      if (t - last >= FRAME_MS - 1) {
        last = t;
        const moving = step();
        draw();
        if (!moving && mouse.x < -1000) { running = false; return; }
      }
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (running || document.hidden) return;
      running = true; raf = requestAnimationFrame(frame);
    };
    const stop = () => { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };

    const onMove = (e) => { if (e.pointerType && e.pointerType !== 'mouse') return; mouse.x = e.clientX; mouse.y = e.clientY; start(); };
    const onLeave = () => { mouse.x = -9999; mouse.y = -9999; start(); };
    const onVis = () => { if (document.hidden) stop(); else if (mouse.x > -1000) start(); };

    layout();
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('resize', layout);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [reduced]);

  return <canvas ref={canvas} className="st-dots" aria-hidden="true" />;
}
