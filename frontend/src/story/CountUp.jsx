import { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

import { useReducedMotion } from './motion.js';

gsap.registerPlugin(useGSAP, ScrollTrigger);

export function formatNumber(value, decimals = 0) {
  return Number.isFinite(value) ? value.toFixed(decimals) : '-';
}

// Number ticker. The element always starts with the final text (so tests,
// screen readers and reduced-motion users see the real value); the animation
// only replays it from zero when the number scrolls into view.
export default function CountUp({ value, decimals = 0, prefix = '', suffix = '', duration = 1.2, className }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  const finalText = `${prefix}${formatNumber(value, decimals)}${suffix}`;

  useGSAP(
    () => {
      const el = ref.current;
      if (reduced || !el || !Number.isFinite(value)) return;
      const counter = { v: 0 };
      el.textContent = `${prefix}${formatNumber(0, decimals)}${suffix}`;
      gsap.to(counter, {
        v: value, duration, ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
        onUpdate: () => { el.textContent = `${prefix}${formatNumber(counter.v, decimals)}${suffix}`; },
        onComplete: () => { el.textContent = finalText; },
      });
    },
    { scope: ref, dependencies: [reduced, value, decimals, prefix, suffix, duration] },
  );

  return (
    <span ref={ref} className={className}>
      {finalText}
    </span>
  );
}
