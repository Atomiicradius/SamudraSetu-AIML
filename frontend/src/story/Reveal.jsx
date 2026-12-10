import { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

import { useReducedMotion } from './motion.js';

gsap.registerPlugin(useGSAP, ScrollTrigger);

// Fades and lifts its children in the first time they scroll into view.
// Under reduced motion it renders them statically.
export default function Reveal({ as: Tag = 'div', delay = 0, y = 24, className, children, ...rest }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();

  useGSAP(
    () => {
      if (reduced || !ref.current) return;
      gsap.fromTo(
        ref.current,
        { opacity: 0, y },
        {
          opacity: 1, y: 0, duration: 0.7, delay, ease: 'power2.out',
          scrollTrigger: { trigger: ref.current, start: 'top 88%', once: true },
        },
      );
    },
    { scope: ref, dependencies: [reduced, y, delay] },
  );

  return (
    <Tag ref={ref} className={className} {...rest}>
      {children}
    </Tag>
  );
}
