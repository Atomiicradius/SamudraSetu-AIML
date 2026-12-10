import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DATASET_FILES, DATASET_ORDER, formatCi, formatRatio, normaliseAll } from '../data/loadResults.js';

// Charts need a canvas; the tests are about the numbers in the text.
vi.mock('./LazyChart.jsx', () => ({ LazyRatioChart: () => null, LazyCoverageChart: () => null }));

import { Chapter1, Chapter5, Chapter6, Chapter7, Chapter8 } from './Chapters.jsx';

const pub = join(process.cwd(), 'public');
const read = (f) => JSON.parse(readFileSync(join(pub, f), 'utf8'));
const raw = Object.fromEntries(DATASET_ORDER.map((id) => [id, read(DATASET_FILES[id])]));
const results = normaliseAll(raw);
const facts = read('story_facts.json');
const text = (ui) => render(ui).container.textContent.replace(/\s+/g, ' ');

describe('story text shows the JSON numbers', () => {
  it('chapter 1: leaky multiples and the first forecast', () => {
    const sim = raw.simulated.horizons;
    const ratios = ['7-Day', '14-Day', '30-Day', '60-Day'].map((h) => sim[h]['lstm (old)'].mae / sim[h].persistence.mae);
    const out = text(<Chapter1 results={results} facts={facts} />);
    expect(out).toContain(`${Math.min(...ratios).toFixed(1)}×`);
    expect(out).toContain(`${Math.max(...ratios).toFixed(1)}×`);
    expect(out).toContain(facts.first_model.pct_change.toFixed(1));
  });

  it('chapter 5: BDI LSTM ratio and interval equal the file', () => {
    const lstm = raw.bdi.horizons['7-Day'].lstm_wf;
    const out = text(<Chapter5 results={results} facts={facts} />);
    expect(out).toContain(`${lstm.mae_ratio_vs_persistence.toFixed(3)}×`);
    expect(out).toContain(`[${lstm.mae_ratio_ci95[0].toFixed(2)}, ${lstm.mae_ratio_ci95[1].toFixed(2)}]`);
  });

  it('chapter 6: BCI TimesFM ratio equals the file', () => {
    const t = raw.bci.horizons['7-Day'].timesfm;
    const out = text(<Chapter6 results={results} facts={facts} />);
    expect(out).toContain(formatRatio(t.mae_ratio_vs_persistence, 2));
  });

  it('chapter 7: coverage numbers equal the file', () => {
    const b = raw.bdi.horizons['60-Day'].timesfm;
    const out = text(<Chapter7 results={results} facts={facts} />);
    expect(out).toContain(`${b.p10_p90_coverage_pct.toFixed(0)}% became ${b.p10_p90_coverage_calibrated_pct.toFixed(0)}%`);
  });

  it('chapter 8: the comparison count equals the number of rows with an interval', () => {
    let n = 0;
    for (const id of ['bdi', 'bci']) {
      for (const h of Object.values(raw[id].horizons)) {
        for (const [k, v] of Object.entries(h)) if (k !== 'persistence' && k !== 'lstm_macro' && v.mae_ratio_ci95) n += 1;
      }
    }
    expect(text(<Chapter8 results={results} facts={facts} />)).toContain(`About ${n} comparisons`);
  });

  it('formatCi uses three decimals when a significant upper bound would print as 1.00', () => {
    const row = { ci: [0.868285, 0.997296] };
    expect(formatCi(row)).toBe('[0.868, 0.997]');
    expect(formatCi({ ci: [0.94, 0.99] })).toBe('[0.94, 0.99]');
  });
});
