import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { reducedMotionNow } from '../story/motion.js';

// Number that counts to its new value and flashes when it changes.
// format(n) renders the number; instant under reduced motion.
export default function Ticker({ value, format = (n) => Math.round(n).toLocaleString('en-US'), className = '' }) {
  const el = useRef(null);
  const shown = useRef(value);
  useEffect(() => {
    const node = el.current;
    if (!node) return undefined;
    if (shown.current === value) { node.textContent = format(value); return undefined; }
    if (reducedMotionNow()) { shown.current = value; node.textContent = format(value); return undefined; }
    const state = { v: shown.current };
    node.classList.remove('pl-flash'); void node.offsetWidth; node.classList.add('pl-flash');
    const tween = gsap.to(state, { v: value, duration: 0.7, ease: 'power2.out', onUpdate: () => { shown.current = state.v; node.textContent = format(state.v); }, onComplete: () => { shown.current = value; node.textContent = format(value); } });
    return () => tween.kill();
  }, [value]);
  return <span ref={el} className={`pl-tick ${className}`.trim()}>{format(value)}</span>;
}
