import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { DATASET_FILES, DATASET_ORDER, HORIZONS, normaliseAll } from './loadResults.js';

const publicDir = join(process.cwd(), 'public'); // vitest runs from frontend/
const raw = Object.fromEntries(
  DATASET_ORDER.map((id) => [id, JSON.parse(readFileSync(join(publicDir, DATASET_FILES[id]), 'utf8'))]),
);
const data = normaliseAll(raw);

// raw key per normalised model id, per dataset
const RAW_KEY = {
  persistence: 'persistence', holt: 'holt', drift: 'persistence+drift', lstm_leaky: 'lstm (old)',
  lstm_v2: 'lstm_v2', lstm_v3: 'lstm_v3', lstm_wf: 'lstm_wf', timesfm: 'timesfm',
};

describe('loadResults normalisation', () => {
  it('returns the six datasets in order', () => {
    expect(data.order).toEqual(['simulated', 'bdry', 'bdi', 'bci', 'bpi', 'bhsi']);
    for (const id of data.order) expect(Object.keys(data.datasets[id].horizons).map(Number)).toEqual(HORIZONS);
  });

  it('keeps every number identical to the JSON', () => {
    for (const id of data.order) {
      for (const h of HORIZONS) {
        const rawBlock = raw[id].horizons[`${h}-Day`];
        const base = rawBlock.persistence.mae;
        for (const [modelId, row] of Object.entries(data.datasets[id].horizons[h].models)) {
          const r = rawBlock[RAW_KEY[modelId]];
          expect(row.mae).toBe(r.mae);
          expect(row.rmse).toBe(r.rmse);
          expect(row.direction).toBe(r.directional_accuracy_pct ?? null);
          expect(row.coverage).toBe(r.p10_p90_coverage_pct ?? null);
          expect(row.coverageCalibrated).toBe(r.p10_p90_coverage_calibrated_pct ?? null);
          expect(row.ratio).toBe(r.mae_ratio_vs_persistence ?? r.mae / base);
          expect(row.ci).toEqual(r.mae_ratio_ci95 ?? null);
        }
      }
    }
  });

  it('gives persistence no direction and ratio 1', () => {
    for (const id of data.order) {
      const p = data.datasets[id].horizons[7].models.persistence;
      expect(p.direction).toBeNull();
      expect(p.ratio).toBe(1);
    }
  });

  it('leaves the exploratory macro row out and keeps it as a note', () => {
    const bdi = data.datasets.bdi;
    for (const h of HORIZONS) expect(Object.keys(bdi.horizons[h].models)).not.toContain('lstm_macro');
    expect(bdi.macro).toEqual({
      inputs: raw.bdi.lstm_macro.chosen.inputs,
      loss: raw.bdi.lstm_macro.chosen.loss,
      shrinkage: raw.bdi.lstm_macro.chosen.shrinkage,
    });
  });

  it('only sets significantlyBetter when the whole interval is below 1', () => {
    for (const id of data.order) {
      for (const h of HORIZONS) {
        for (const row of Object.values(data.datasets[id].horizons[h].models)) {
          if (row.significantlyBetter) expect(row.ci[1]).toBeLessThan(1);
        }
      }
    }
  });
});
