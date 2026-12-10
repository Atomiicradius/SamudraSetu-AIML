import { useEffect, useRef } from 'react';

const ICONS = { info: '\u25C6', stat: '\u25CF', warning: '\u25B2', note: '\u25A0' };

const canTilt = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  && !window.matchMedia('(pointer: coarse)').matches;

// Dark glass card with a gradient border, a spotlight that follows the cursor
// and a slight 3D tilt (off on touch screens and under reduced motion).
// variant: info (icon, title, short text) | stat (big value + label) | warning | note
export default function HoloCard({ variant = 'info', title, lead, value, label, step, raw = false, as: Tag = 'div', className = '', children, ...rest }) {
  const ref = useRef(null);
  const tilt = useRef(false);
  useEffect(() => { tilt.current = canTilt(); }, []);

  const onMove = (e) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    if (tilt.current) {
      el.style.setProperty('--ry', `${((x - 0.5) * 8).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${((0.5 - y) * 8).toFixed(2)}deg`);
    }
  };
  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.removeProperty('--rx'); el.style.removeProperty('--ry');
  };

  return (
    <Tag ref={ref} className={`holo is-${variant} ${className}`.trim()} onPointerMove={onMove} onPointerLeave={onLeave} {...rest}>
      {variant === 'stat' ? (
        <>
          <div className="holo-value">{value}</div>
          <div className="holo-label">{label}</div>
        </>
      ) : (
        <>
          <div className="holo-head">
            <span className="holo-icon" aria-hidden="true">{step != null ? step : ICONS[variant]}</span>
            {title && <h3 className="holo-title">{title}</h3>}
          </div>
          {raw ? <div className="holo-text">{children}</div> : <p className="holo-text">{lead && <strong>{lead} </strong>}{children}</p>}
        </>
      )}
    </Tag>
  );
}

export function HoloGrid({ cols = 3, children, className = '' }) {
  return <div className={`holo-grid cols-${cols} ${className}`.trim()}>{children}</div>;
}
