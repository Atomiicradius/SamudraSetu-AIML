import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import gsap from 'gsap';

import { reducedMotionNow } from './motion.js';

export const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/story', label: 'Story' },
  { to: '/explorer', label: 'Explorer' },
  { to: '/forecast', label: 'Forecast' },
  { to: '/planner', label: 'Planner' },
  { to: '/method', label: 'Method' },
];

export default function Navbar() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const listRef = useRef(null);
  const barRef = useRef(null);
  const first = useRef(true);

  // Slide the lime underline under the active link.
  useLayoutEffect(() => {
    const place = (animate) => {
      const list = listRef.current;
      const bar = barRef.current;
      const active = list?.querySelector('a.is-active');
      if (!bar) return;
      if (!active) { bar.style.opacity = '0'; return; }
      const target = { x: active.offsetLeft, width: active.offsetWidth, opacity: 1 };
      if (animate && !reducedMotionNow()) gsap.to(bar, { ...target, duration: 0.4, ease: 'power3.out' });
      else gsap.set(bar, target);
    };
    place(!first.current);
    first.current = false;
    const onResize = () => place(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [pathname]);

  // Close the mobile menu on navigation, on Escape, and lock page scroll while open.
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.documentElement.style.overflow = prev; };
  }, [open]);

  const links = (cls) => NAV_LINKS.map((l) => (
    <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `${cls}${isActive ? ' is-active' : ''}`}>{l.label}</NavLink>
  ));

  return (
    <>
    <header className="st-nav">
      <NavLink to="/" className="st-brand" aria-label="SamudraSetu home">
        <span className="st-brand-mark" aria-hidden="true" />SamudraSetu
      </NavLink>
      <nav aria-label="Main" className="st-nav-links" ref={listRef}>
        {links('st-nav-link')}
        <span className="st-nav-bar" ref={barRef} aria-hidden="true" />
      </nav>
      <button type="button" className="st-menu-btn" aria-expanded={open} aria-controls="st-menu" onClick={() => setOpen((o) => !o)}>
        <span className="st-menu-lines" aria-hidden="true" />
        <span className="st-sr">{open ? 'Close menu' : 'Open menu'}</span>
      </button>
    </header>
    <div id="st-menu" className={`st-menu${open ? ' is-open' : ''}`} hidden={!open}>
        <nav aria-label="Mobile">{links('st-menu-link')}</nav>
        <a className="st-menu-legacy" href="/legacy">Original dashboard (earlier prototype)</a>
    </div>
    </>
  );
}
