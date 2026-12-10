import { useEffect, useState } from 'react';
import { SECTIONS } from './sections.js';
import SmoothScroll from './SmoothScroll.jsx';
import { getLenis, reducedMotionNow } from './motion.js';

// Which section the reader is in: the last one whose top has passed 40% of the
// viewport. Pinned chapters sit inside a pin-spacer, so measure that instead.
function useActiveSection() {
  const [active, setActive] = useState(SECTIONS[0].id);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.4;
      let current = SECTIONS[0].id;
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id);
        if (!el) continue;
        const ref = el.closest('.pin-spacer') || el;
        if (ref.getBoundingClientRect().top <= line) current = s.id;
      }
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return active;
}

export function jumpTo(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const lenis = getLenis();
  if (lenis) lenis.scrollTo(el, { offset: -56 });
  else el.scrollIntoView({ behavior: reducedMotionNow() ? 'auto' : 'smooth', block: 'start' });
  el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

export function Shell({ children }) {
  const active = useActiveSection();
  const index = Math.max(0, SECTIONS.findIndex((s) => s.id === active));

  useEffect(() => {
    document.body.classList.add('story-body');
    return () => document.body.classList.remove('story-body');
  }, []);

  return (
    <div className="story-root">
      <SmoothScroll />
      <a className="st-skip" href="#main" onClick={(e) => { e.preventDefault(); jumpTo('main'); }}>Skip to content</a>
      <header className="st-nav">
        <a className="st-brand" href="#top" onClick={(e) => { e.preventDefault(); jumpTo('top'); }}>
          SamudraSetu
        </a>
        <span className="st-nav-now" aria-live="polite">{SECTIONS[index].title}</span>
        <nav aria-label="Page sections" className="st-nav-links">
          <a href="#explorer" onClick={(e) => { e.preventDefault(); jumpTo('explorer'); }}>Explorer</a>
          <a href="#method" onClick={(e) => { e.preventDefault(); jumpTo('method'); }}>Method</a>
          <a href="#limits" onClick={(e) => { e.preventDefault(); jumpTo('limits'); }}>Limitations</a>
        </nav>
        <div className="st-progress" aria-hidden="true">
          <div className="st-progress-bar" style={{ transform: `scaleX(${(index + 1) / SECTIONS.length})` }} />
        </div>
      </header>

      <nav className="st-rail" aria-label="Chapters">
        <ol>
          {SECTIONS.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                className={`st-rail-dot${s.id === active ? ' is-active' : ''}${i < index ? ' is-past' : ''}`}
                aria-label={s.title}
                aria-current={s.id === active ? 'true' : undefined}
                onClick={() => jumpTo(s.id)}
              >
                <span className="st-rail-label">{s.title}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <main id="main">{children}</main>

      <footer className="st-footer">
        <span>SamudraSetu · LSTM and TimesFM compared with persistence and Holt baselines</span>
        {/* Plain link on purpose: a full page load keeps the two stylesheets apart. */}
        <a href="/legacy">Original dashboard (earlier prototype)</a>
      </footer>
    </div>
  );
}
