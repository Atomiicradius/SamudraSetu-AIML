import { createContext, useContext, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

import { useReducedMotion } from './motion.js';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const ChapterContext = createContext({ entered: true, progress: 1 });

// True once the chapter has scrolled into view (always true when static).
// Charts render when this flips so their own entry animation draws them.
export const useChapter = () => useContext(ChapterContext);

// Full-viewport chapter. On wide, tall screens it is pinned while a timeline
// fades and blurs the content in, holds it, then fades it out into the next
// chapter. On small screens or under reduced motion it is an ordinary section.
export default function Chapter({ id, labelledBy, hold = 1, className = '', children }) {
  const rootRef = useRef(null);
  const innerRef = useRef(null);
  const reduced = useReducedMotion();
  const [entered, setEntered] = useState(reduced);

  useGSAP(
    () => {
      if (reduced) { setEntered(true); return undefined; }
      const mm = gsap.matchMedia();
      mm.add('(min-width: 900px) and (min-height: 640px)', () => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: rootRef.current, start: 'top top', end: `+=${Math.round(100 * (1 + hold))}%`,
            pin: true, scrub: 0.6, anticipatePin: 1,
            onEnter: () => setEntered(true), onEnterBack: () => setEntered(true),
          },
        });
        tl.fromTo(innerRef.current, { opacity: 0, y: 48, filter: 'blur(10px)' },
          { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.25, ease: 'none' })
          .to(innerRef.current, { opacity: 1, duration: hold }) // hold
          .to(innerRef.current, { opacity: 0, y: -40, filter: 'blur(10px)', duration: 0.25, ease: 'none' });
      });
      mm.add('(max-width: 899px), (max-height: 639px)', () => {
        ScrollTrigger.create({ trigger: rootRef.current, start: 'top 80%', once: true, onEnter: () => setEntered(true) });
      });
      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [reduced, hold] },
  );

  return (
    <ChapterContext.Provider value={{ entered: reduced || entered }}>
      <section id={id} ref={rootRef} className={`st-chapter ${className}`} aria-labelledby={labelledBy}>
        <div ref={innerRef} className="st-chapter-inner">{children}</div>
      </section>
    </ChapterContext.Provider>
  );
}
