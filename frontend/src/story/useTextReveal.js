import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { reducedMotionNow } from './motion.js';

gsap.registerPlugin(ScrollTrigger);

// One shared text-reveal helper for every page (not hand-rolled per page).
//  - headings slide up word by word out of a mask,
//  - eyebrow labels slide in from the left,
//  - paragraphs, list items, cards, panels and tables fade and lift in as they
//    enter the viewport (siblings entering together are staggered).
// New elements that React adds later (after data loads, on a dataset toggle)
// are picked up by a MutationObserver. Fail-safe: if the reader has not
// scrolled 4 s after an element appeared, everything still hidden is shown.
// Under prefers-reduced-motion nothing is hidden at all.
const HEADINGS = 'h1, h2, h3';
const KICKER = '.st-kicker';
const BLOCKS = 'p, li, .st-stat, .st-card, .holo, .st-table-wrap, .st-panel, .st-cta-row, .st-chips, .st-callout, .st-note, .st-controls';
const CONTAINERS = '.st-stat, .st-card, .holo, .st-table-wrap, .st-panel, .st-callout, li, .st-cta-row, .st-chips, .st-controls';
const SKIP = '.sb, .st-nav, .st-menu, .sb-banner, .st-hero-visual, [data-no-reveal]';

const inScope = (el) => !el.dataset.rv && !el.closest(SKIP);
const isNested = (el) => Boolean(el.parentElement?.closest(CONTAINERS));

function splitWords(el) {
  if (el.childNodes.length !== 1 || el.firstChild.nodeType !== 3) return [el];
  const words = el.textContent.split(/\s+/).filter(Boolean);
  el.setAttribute('aria-label', el.textContent);
  el.textContent = '';
  const inner = [];
  words.forEach((w, i) => {
    const outer = document.createElement('span');
    outer.className = 'rv-w';
    outer.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.className = 'rv-wi';
    span.textContent = w;
    outer.appendChild(span);
    el.appendChild(outer);
    if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
    inner.push(span);
  });
  return inner;
}

export function revealTextIn(root) {
  const reveals = []; // idempotent functions that show an element immediately
  const ctx = gsap.context(() => {}, root);
  let scrolled = false;
  const onScroll = () => { scrolled = true; };
  window.addEventListener('scroll', onScroll, { passive: true });
  let failTimer = 0;

  const armFailSafe = () => {
    clearTimeout(failTimer);
    failTimer = setTimeout(() => { if (!scrolled) reveals.forEach((fn) => fn()); }, 4000);
  };

  const process = () => {
    ctx.add(() => {
      const fresh = (sel) => [...root.querySelectorAll(sel)].filter(inScope);
      let any = false;

      fresh(HEADINGS).forEach((el) => {
        el.dataset.rv = '1'; any = true;
        const targets = splitWords(el);
        const split = targets[0] !== el;
        let done = false;
        const show = (animate = true) => {
          if (done) return; done = true;
          gsap.to(targets, { yPercent: 0, opacity: 1, duration: animate ? 0.85 : 0.01, ease: 'power3.out', stagger: animate ? 0.055 : 0, clearProps: 'transform,opacity' });
        };
        gsap.set(targets, split ? { yPercent: 115 } : { opacity: 0, y: 24 });
        reveals.push(() => show(false));
        ScrollTrigger.create({ trigger: el, start: 'top 92%', once: true, onEnter: () => show(true) });
      });

      fresh(KICKER).forEach((el) => {
        el.dataset.rv = '1'; any = true;
        let done = false;
        const show = (animate = true) => { if (done) return; done = true; gsap.to(el, { opacity: 1, x: 0, duration: animate ? 0.7 : 0.01, ease: 'power2.out', clearProps: 'transform,opacity' }); };
        gsap.set(el, { opacity: 0, x: -28 });
        reveals.push(() => show(false));
        ScrollTrigger.create({ trigger: el, start: 'top 94%', once: true, onEnter: () => show(true) });
      });

      const blocks = fresh(BLOCKS).filter((el) => !el.matches(HEADINGS) && !isNested(el));
      if (blocks.length) {
        any = true;
        blocks.forEach((el) => { el.dataset.rv = '1'; });
        const shown = new WeakSet();
        const show = (els, animate = true) => {
          const todo = els.filter((e) => !shown.has(e));
          todo.forEach((e) => shown.add(e));
          if (todo.length) gsap.to(todo, { opacity: 1, y: 0, duration: animate ? 0.75 : 0.01, ease: 'power2.out', stagger: animate ? 0.09 : 0, clearProps: 'transform,opacity' });
        };
        gsap.set(blocks, { opacity: 0, y: 24 });
        reveals.push(() => show(blocks, false));
        ScrollTrigger.batch(blocks, { start: 'top 94%', once: true, onEnter: (batch) => show(batch, true) });
      }
      if (any) { armFailSafe(); ScrollTrigger.refresh(); }
    });
  };

  process();
  let frame = 0;
  const mo = new MutationObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; process(); });
  });
  mo.observe(root, { childList: true, subtree: true });
  const refresh = () => ScrollTrigger.refresh();
  if (document.fonts?.ready) document.fonts.ready.then(refresh);
  const late = setTimeout(refresh, 500);

  return () => {
    mo.disconnect(); clearTimeout(failTimer); clearTimeout(late);
    if (frame) cancelAnimationFrame(frame);
    window.removeEventListener('scroll', onScroll);
    ctx.revert();
  };
}

export function useTextReveal(ref, key) {
  useEffect(() => {
    if (reducedMotionNow() || !ref.current) return undefined;
    return revealTextIn(ref.current);
  }, [ref, key]);
}
