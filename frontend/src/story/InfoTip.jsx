import { useId, useState } from 'react';

// Small "i" button with a popover. Opens on hover, focus or click; closes on Escape or blur.
export default function InfoTip({ text, label = 'More information' }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span className="st-info" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="st-info-btn" aria-label={label} aria-describedby={open ? id : undefined} aria-expanded={open}
        onClick={() => setOpen((o) => !o)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>i</button>
      {open && <span role="tooltip" id={id} className="st-info-pop">{text}</span>}
    </span>
  );
}
