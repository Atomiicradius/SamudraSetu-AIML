import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// WCAG contrast of the dark text used on lime buttons, and a scan of the stylesheet:
// every rule that paints a lime background must also set dark text.
const css = readFileSync(join(process.cwd(), 'src/styles/story.css'), 'utf8');
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const token = (name) => css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))[1];

describe('lime backgrounds', () => {
  it('dark text on lime is at least 4.5:1', () => {
    expect(ratio(token('--on-lime'), token('--timesfm'))).toBeGreaterThanOrEqual(4.5);
  });

  it('every rule with a lime background sets the dark text colour', () => {
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
    const lime = rules.filter((r) => /background(-color)?:\s*(var\(--timesfm\)|#C6F432)/i.test(r.body));
    expect(lime.length).toBeGreaterThan(3);
    // Decorative shapes that carry no text.
    const decorative = /brand-mark|progress-bar|nav-bar|st-wipe|st-swatch|sb-amb|st-menu-lines/;
    lime.filter((r) => !decorative.test(r.sel)).forEach((r) => {
      expect(r.body, r.sel).toMatch(/color:\s*(var\(--on-lime\)|#07101f|#070B14)/i);
    });
  });
});
