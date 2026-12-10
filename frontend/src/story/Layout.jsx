import { Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import gsap from 'gsap';

import DotBackground from './DotBackground.jsx';
import Navbar from './Navbar.jsx';
import SmoothScroll from './SmoothScroll.jsx';
import { getLenis, reducedMotionNow } from './motion.js';
import '../styles/story.css';

// Lime wipe plus a quick fade between routes. Opacity only: a transform on an
// ancestor would break the position:fixed pinning that ScrollTrigger uses.
function PageTransition({ pathname, mainRef }) {
  const wipe = useRef(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    if (reducedMotionNow() || !wipe.current) return undefined;
    const tl = gsap.timeline();
    tl.fromTo(wipe.current, { xPercent: -101, autoAlpha: 1 }, { xPercent: 101, duration: 0.4, ease: 'power3.inOut' })
      .set(wipe.current, { autoAlpha: 0 })
      .fromTo(mainRef.current, { opacity: 0 }, { opacity: 1, duration: 0.35, clearProps: 'opacity' }, 0.05);
    return () => { tl.kill(); gsap.set(wipe.current, { autoAlpha: 0 }); gsap.set(mainRef.current, { clearProps: 'opacity' }); };
  }, [pathname, mainRef]);
  return <div className="st-wipe" ref={wipe} aria-hidden="true" />;
}

export default function Layout() {
  const { pathname } = useLocation();
  const mainRef = useRef(null);

  useEffect(() => {
    document.body.classList.add('story-body');
    return () => document.body.classList.remove('story-body');
  }, []);

  // Every route starts at the top.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    getLenis()?.scrollTo(0, { immediate: true });
  }, [pathname]);

  return (
    <div className="story-root">
      <DotBackground />
      {/* Keyed so Lenis and its ScrollTrigger hooks are rebuilt for each route. */}
      <SmoothScroll key={pathname} />
      <a className="st-skip" href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>Skip to content</a>
      <Navbar />
      <PageTransition pathname={pathname} mainRef={mainRef} />
      <main id="main" ref={mainRef} tabIndex={-1} className="st-main">
        <Suspense fallback={<p className="st-body st-loading" role="status">Loading…</p>}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="st-footer">
        <span>SamudraSetu · LSTM and TimesFM compared with persistence and Holt baselines</span>
        {/* Plain link on purpose: a full page load keeps the two stylesheets apart. */}
        <a href="/legacy">Original dashboard (earlier prototype)</a>
      </footer>
    </div>
  );
}
