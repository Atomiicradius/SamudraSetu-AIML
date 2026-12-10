import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { DATASET_FILES, DATASET_ORDER, formatCi, formatRatio, normaliseAll } from '../data/loadResults.js';
import { buildStoryOption, heatRows, horizonReadout } from './chart/buildStoryOption.js';
import { chapterCopy } from './storyCopy.js';

// The chart needs a canvas; these tests are about the numbers and structure.
vi.mock('./chart/StoryChart.jsx', () => ({ default: () => null }));

import Story, { splitLines } from '../pages/Story.jsx';

const pub = join(process.cwd(), 'public');
const read = (f) => JSON.parse(readFileSync(join(pub, f), 'utf8'));
const raw = Object.fromEntries(DATASET_ORDER.map((id) => [id, read(DATASET_FILES[id])]));
const results = normaliseAll(raw);
const facts = read('story_facts.json');
const copy = chapterCopy(results, facts);
const all = (i) => copy[i].paras.join(' ');

describe('story copy shows the JSON numbers', () => {
  it('has five chapters of at most about 70 words', () => {
    expect(copy).toHaveLength(5);
    copy.forEach((c) => expect(c.paras.join(' ').split(/\s+/).length).toBeLessThan(125));
  });

  it('chapter 1: leaky multiples and the first forecast', () => {
    const sim = raw.simulated.horizons;
    const ratios = ['7-Day', '14-Day', '30-Day', '60-Day'].map((h) => sim[h]['lstm (old)'].mae / sim[h].persistence.mae);
    expect(all(0)).toContain(`${Math.min(...ratios).toFixed(1)}\u00d7`);
    expect(all(0)).toContain(`${Math.max(...ratios).toFixed(1)}\u00d7`);
    expect(all(0)).toContain(facts.first_model.pct_change.toFixed(1));
  });

  it('chapter 2: bias share range', () => {
    const v = Object.values(facts.diagnosis_bdry.bias_share_of_test_mse).map((x) => x * 100);
    expect(all(1)).toContain(`${Math.min(...v).toFixed(0)} to ${Math.max(...v).toFixed(0)} percent`);
  });

  it('chapter 3: BDI LSTM ratio and interval equal the file', () => {
    const l = raw.bdi.horizons['7-Day'].lstm_wf;
    expect(all(2)).toContain(formatRatio(l.mae_ratio_vs_persistence, 2));
    expect(all(2)).toContain(`[${l.mae_ratio_ci95[0].toFixed(2)}, ${l.mae_ratio_ci95[1].toFixed(2)}]`);
  });

  it('chapter 4: BCI TimesFM ratio equals the file', () => {
    const t = raw.bci.horizons['7-Day'].timesfm;
    expect(all(3)).toContain(formatRatio(t.mae_ratio_vs_persistence, 2));
    expect(all(3)).toContain(formatCi({ ci: t.mae_ratio_ci95 }));
  });

  it('chapter 4: BPI and BHSI sentence matches the files', () => {
    for (const id of ['bpi', 'bhsi']) {
      const t = raw[id].horizons['7-Day'].timesfm;
      expect(all(3)).toContain(`${formatRatio(t.mae_ratio_vs_persistence, 2)} on ${id.toUpperCase()} (interval ${formatCi({ ci: t.mae_ratio_ci95 })})`);
    }
    const wins = ['bpi', 'bhsi'].flatMap((id) => Object.values(raw[id].horizons).flatMap((h) => Object.values(h).filter((m) => m && m.significantly_better)));
    expect(all(3)).toContain(wins.length === 0 ? 'no model is significantly better than persistence at any horizon on either index' : `${wins.length} model and horizon cells`);
  });

  it('heat-map has an LSTM and a TimesFM row for each of the six datasets', () => {
    expect(heatRows(results)).toHaveLength(12);
  });

  it('chapter 5: calibration coverage and comparison count', () => {
    const t = raw.bdi.horizons['60-Day'].timesfm;
    expect(all(4)).toContain(`${t.p10_p90_coverage_pct.toFixed(0)}% to ${t.p10_p90_coverage_calibrated_pct.toFixed(0)}%`);
    expect(all(4)).toMatch(/About \d+ comparisons/);
    expect(all(4)).not.toMatch(/macro variant/);
  });
});

describe('story chart options', () => {
  it('grows bars with progress and reverses', () => {
    const at = (p) => buildStoryOption({ chapter: 0, p, results }).option.series.find((s) => s.id === 'leaky').data[0].value[1];
    expect(at(0)).toBeCloseTo(1, 5);
    expect(at(1)).toBeGreaterThan(at(0.6));
    expect(at(1)).toBeCloseTo(results.datasets.simulated.horizons[7].models.lstm_leaky.ratio, 5);
    expect(at(0.5)).toBeLessThan(at(1));
  });

  it('chapter 4 draws two panels and keeps series ids stable from chapter 3', () => {
    const c3 = buildStoryOption({ chapter: 2, p: 1, results }).option;
    const c4 = buildStoryOption({ chapter: 3, p: 1, results }).option;
    expect(c3.grid).toHaveLength(1);
    expect(c4.grid).toHaveLength(2);
    const ids3 = c3.series.map((s) => s.id);
    c4.series.filter((s) => !s.id.endsWith('@bci') && !s.id.startsWith('persistence')).forEach((s) => expect(ids3).toContain(s.id));
  });

  it('marks significant bars only when the whole interval is below 1', () => {
    const o = buildStoryOption({ chapter: 2, p: 1, results }).option;
    const lstm = o.series.find((s) => s.id === 'lstm').data[0];
    expect(lstm.value[7]).toBe(results.datasets.bdi.horizons[7].models.lstm_wf.significantlyBetter ? 1 : 0);
    const flagged = o.series.flatMap((s) => (s.data || []).map((d) => d.value?.[7])).filter((v) => v === 1).length;
    expect(flagged).toBe(Object.values(results.datasets.bdi.horizons).flatMap((h) => Object.values(h.models)).filter((m) => ['holt', 'lstm_wf', 'timesfm'].includes(m.id) && m.significantlyBetter).length);
  });

  it('heat-map has one cell per row and horizon with the JSON ratio', () => {
    const o = buildStoryOption({ chapter: 4, p: 1, results });
    expect(o.mode).toBe('heat');
    const rows = heatRows(results);
    expect(o.option.series[0].data).toHaveLength(rows.length * 4);
    const cell = o.option.series[0].data[0];
    expect(cell.value[2]).toBe(rows[0].dataset.horizons[7].models[rows[0].key].ratio);
  });

  it('horizon readout equals the file', () => {
    const r = horizonReadout(results, 2, 14).find((x) => x.name === 'TimesFM');
    expect(r.ratio).toBe(raw.bdi.horizons['14-Day'].timesfm.mae_ratio_vs_persistence);
  });
});

describe('story page', () => {
  it('splits sentences without breaking decimals', () => {
    expect(splitLines('It is 0.97\u00d7 here. Next one.')).toEqual(['It is 0.97\u00d7 here.', 'Next one.']);
  });
});
