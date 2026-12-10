import { useEffect, useState } from 'react';

// True when the user asks for reduced motion, or when matchMedia is missing
// (tests, very old browsers): in both cases everything is shown statically.
export function reducedMotionNow() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(reducedMotionNow);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

// The Lenis instance, when smooth scroll is running (set by <SmoothScroll>).
let lenisInstance = null;
export const setLenis = (instance) => { lenisInstance = instance; };
export const getLenis = () => lenisInstance;
