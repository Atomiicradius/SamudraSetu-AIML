import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

import { setLenis, useReducedMotion } from './motion.js';

gsap.registerPlugin(useGSAP, ScrollTrigger);

// Lenis smooth scroll driven by the GSAP ticker, so ScrollTrigger and Lenis
// share one clock. Does nothing under prefers-reduced-motion.
export default function SmoothScroll() {
  const reduced = useReducedMotion();

  useGSAP(
    () => {
      if (reduced) return undefined;
      const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
      setLenis(lenis);
      lenis.on('scroll', ScrollTrigger.update);
      const tick = (time) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      return () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
        setLenis(null);
      };
    },
    { dependencies: [reduced] },
  );

  return null;
}
