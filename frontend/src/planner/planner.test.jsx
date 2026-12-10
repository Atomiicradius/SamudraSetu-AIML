import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { DATASET_FILES, DATASET_ORDER, normaliseAll } from '../data/loadResults.js';
import { PlannerView, PROXY_BADGE } from './Planner.jsx';
import { costImpact, costRows, indexFor, modelForecasts, plainRead, testedRow } from './plannerMath.js';
import { DEFAULT_SCENARIO } from '../data/scenarioOptions.js';

vi.mock('../story/charts/EChart.jsx', () => ({ default: ({ label }) => <div role="img" aria-label={label} /> }));
afterEach(cleanup);
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf-8'));
const snapshot = read('../../public/planner_forecasts.json');
const results = normaliseAll(Object.fromEntries(DATASET_ORDER.map((id) => [id, read(`../../public/${DATASET_FILES[id]}`)])));
const sc = (over) => ({ ...DEFAULT_SCENARIO, ...over });

describe('planner', () => {
  it('Capesize uses BCI, other classes fall back to the BDI proxy', () => {
    expect(indexFor('Capesize', snapshot)).toMatchObject({ code: 'bci', proxy: false });
    for (const c of ['Panamax', 'Supramax', 'Handysize']) expect(indexFor(c, snapshot)).toMatchObject({ code: 'bdi', proxy: true });
    const withBpi = { indices: { ...snapshot.indices, bpi: snapshot.indices.bdi } };
    expect(indexFor('Panamax', withBpi)).toMatchObject({ code: 'bpi', proxy: false });
  });

  it('switching vessel class changes the index and shows the proxy badge', () => {
    render(<PlannerView snapshot={snapshot} results={results} />);
    expect(screen.getByTestId('index-code').textContent).toBe('BCI');
    expect(screen.queryByTestId('proxy-badge')).toBeNull();
    fireEvent.change(screen.getByLabelText('Vessel class'), { target: { value: 'Panamax' } });
    expect(screen.getByTestId('index-code').textContent).toBe('BDI');
    expect(screen.getByTestId('proxy-badge').textContent).toBe(PROXY_BADGE);
  });

  it('cost impact equals cargo x rate x percent change from the JSON', () => {
    const idx = snapshot.indices.bci;
    const f = modelForecasts(idx, 30).find((x) => x.key === 'timesfm');
    const t = idx.forecasts.timesfm['30'];
    expect(f.pct).toBeCloseTo(((t.median / idx.last) - 1) * 100, 10);
    const row = costRows(modelForecasts(idx, 30), 150000, 20).find((r) => r.key === 'timesfm');
    expect(row.mid).toBeCloseTo(150000 * 20 * ((t.median / idx.last) - 1), 6);
    expect(row.low).toBeCloseTo(150000 * 20 * ((t.p10 / idx.last) - 1), 6);
    expect(row.high).toBeCloseTo(150000 * 20 * ((t.p90 / idx.last) - 1), 6);
    expect(costImpact(1000, 10, 5)).toBe(500);
  });

  it('shows the ratio and interval from the results JSON, tick only when the interval is below 1', () => {
    render(<PlannerView snapshot={snapshot} results={results} initial={sc({ horizon_steps: 14 })} />);
    for (const key of ['holt', 'lstm', 'timesfm']) {
      const row = testedRow(results, 'bci', key, 14);
      expect(row).toBeTruthy();
      expect(screen.getAllByText(new RegExp(`${row.ratio.toFixed(2)}\u00d7 persistence`)).length).toBeGreaterThan(0);
      expect(row.significantlyBetter).toBe(row.ci[1] < 1);
    }
  });

  it('plain read says not tested when no row exists and never uses recommendation wording', () => {
    const r = plainRead({ key: 'timesfm', pct: 2 }, null);
    expect(r.text).toContain('Direction: up.');
    expect(r.text).toContain('not tested');
    render(<PlannerView snapshot={snapshot} results={results} />);
    expect(screen.getByTestId('plain-read').textContent).toMatch(/treat this as a scenario, not a prediction/);
    expect(document.body.textContent).not.toMatch(/recommend/i);
  });
});
