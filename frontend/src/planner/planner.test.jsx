import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { DATASET_FILES, DATASET_ORDER, normaliseAll } from '../data/loadResults.js';
import { PlannerView, PROXY_BADGE } from './Planner.jsx';
import { costImpact, costRows, indexFor, modelForecasts, modelReads, haversineNm, staleInfo, totals, voyage, scenarioLines, testedRow } from './plannerMath.js';
import { DEFAULT_SCENARIO } from '../data/scenarioOptions.js';

vi.mock('../story/charts/EChart.jsx', () => ({ default: ({ label }) => <div role="img" aria-label={label} /> }));
afterEach(cleanup);
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf-8'));
const snapshot = read('../../public/planner_forecasts.json');
const results = normaliseAll(Object.fromEntries(DATASET_ORDER.map((id) => [id, read(`../../public/${DATASET_FILES[id]}`)])));
const sc = (over) => ({ ...DEFAULT_SCENARIO, ...over });

describe('planner', () => {
  it('each class uses its own index; only Supramax falls back to the BDI proxy', () => {
    expect(indexFor('Capesize', snapshot)).toMatchObject({ code: 'bci', proxy: false });
    expect(indexFor('Panamax', snapshot)).toMatchObject({ code: 'bpi', proxy: false });
    expect(indexFor('Handysize', snapshot)).toMatchObject({ code: 'bhsi', proxy: false });
    expect(indexFor('Supramax', snapshot)).toMatchObject({ code: 'bdi', proxy: true });
    // an index missing from the file is a proxy, never silently class-specific
    const without = { indices: { bdi: snapshot.indices.bdi, bci: snapshot.indices.bci } };
    expect(indexFor('Panamax', without)).toMatchObject({ code: 'bdi', proxy: true });
  });

  it('switching vessel class changes the index; the proxy badge shows only for Supramax', () => {
    render(<PlannerView snapshot={snapshot} results={results} />);
    const pick = (v) => fireEvent.change(screen.getByLabelText(/Vessel class/), { target: { value: v } });
    expect(screen.getByTestId('index-code').textContent).toBe('BCI');
    expect(screen.queryByTestId('proxy-badge')).toBeNull();
    pick('Panamax');
    expect(screen.getByTestId('index-code').textContent).toBe('BPI');
    expect(screen.queryByTestId('proxy-badge')).toBeNull();
    pick('Handysize');
    expect(screen.getByTestId('index-code').textContent).toBe('BHSI');
    pick('Supramax');
    expect(screen.getByTestId('index-code').textContent).toBe('BDI');
    expect(screen.getByTestId('proxy-badge').textContent).toBe(PROXY_BADGE);
  });

  it('BPI and BHSI cards show the ratio and interval from their results files', () => {
    for (const [cls, code] of [['Panamax', 'bpi'], ['Handysize', 'bhsi']]) {
      render(<PlannerView snapshot={snapshot} results={results} initial={sc({ vessel_class: cls, horizon_steps: 30 })} />);
      for (const key of ['holt', 'lstm', 'timesfm']) {
        const row = testedRow(results, code, key, 30);
        expect(row).toBeTruthy();
        expect(screen.getAllByText(new RegExp(`${row.ratio.toFixed(2)}\\u00d7 persistence`)).length).toBeGreaterThan(0);
        expect(row.significantlyBetter).toBe(row.ci[1] < 1);
      }
      cleanup();
    }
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

  it('writes one read line per model and flags disagreement', () => {
    const idx = snapshot.indices.bci;
    const fs = modelForecasts(idx, 7);
    const reads = modelReads(fs, results, 'bci', 7);
    expect(reads.lines).toHaveLength(fs.length);
    const tf = reads.lines.find((l) => l.key === 'timesfm');
    const row = testedRow(results, 'bci', 'timesfm', 7);
    expect(tf.text).toContain(`${row.ratio.toFixed(2)}\u00d7`);
    expect(tf.text).toContain(row.significantlyBetter ? 'significant at this horizon' : 'not significant');
    const spread = Math.max(...fs.map((f) => f.pct)) - Math.min(...fs.map((f) => f.pct));
    expect(reads.disagree).toBe(spread > 5);
    const none = modelReads([{ key: 'timesfm', label: 'TimesFM', pct: 2 }], { datasets: {} }, 'bci', 7);
    expect(none.lines[0].text).toContain('not tested');
  });

  it('page shows per-model lines, no recommendation wording', () => {
    render(<PlannerView snapshot={snapshot} results={results} />);
    expect(screen.getByTestId('plain-read').querySelectorAll('li').length).toBeGreaterThanOrEqual(4);
    expect(document.body.textContent).toMatch(/scenario, not a prediction/);
    expect(document.body.textContent).not.toMatch(/recommend/i);
  });

  it('stale badge appears for BCI but not for the current BDI proxy', () => {
    const today = new Date('2026-12-10T00:00:00Z');
    render(<PlannerView snapshot={snapshot} results={results} today={today} />);
    expect(screen.getByTestId('stale-badge').textContent).toContain(snapshot.indices.bci.as_of);
    fireEvent.change(screen.getByLabelText(/Vessel class/), { target: { value: 'Supramax' } });
    expect(screen.queryByTestId('stale-badge')).toBeNull();
    expect(staleInfo(snapshot.indices.bdi, today).stale).toBe(false);
    expect(staleInfo(snapshot.indices.bci, today).stale).toBe(true);
  });

  it('voyage maths: distance, days at the assumed speed, closest horizon', () => {
    expect(haversineNm([0, 0], [0, 1])).toBeCloseTo(60, 0);
    const v = voyage('Australia', 'Paradip');
    expect(v.days).toBeCloseTo(v.nm / (13 * 24), 10);
    expect(v.steps).toBeCloseTo(v.days * 5 / 7, 10);
    expect([7, 14, 30, 60]).toContain(v.closest);
    render(<PlannerView snapshot={snapshot} results={results} initial={sc({ horizon_steps: 60 })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Use closest horizon' }));
    expect(screen.getByRole('button', { name: String(v.closest) }).getAttribute('aria-pressed')).toBe('true');
  });

  it('congestion changes the scenario line and the total but not the model number', () => {
    const a = scenarioLines(sc({ congestion_level: 'Low' }), 150000, 20);
    const b = scenarioLines(sc({ congestion_level: 'High' }), 150000, 20);
    expect(b[0].amount).toBeGreaterThan(a[0].amount);
    expect(totals(100, b).total).toBe(100 + b[0].amount + b[1].amount);
    render(<PlannerView snapshot={snapshot} results={results} />);
    const model = screen.getByTestId('sum-model').textContent;
    const total = screen.getByTestId('sum-total').textContent;
    fireEvent.change(screen.getByLabelText(/Port congestion/), { target: { value: 'High' } });
    expect(screen.getByTestId('sum-model').textContent).toBe(model);
    expect(screen.getByTestId('sum-total').textContent).not.toBe(total);
  });

  it('changing only the origin leaves the forecast unchanged', () => {
    render(<PlannerView snapshot={snapshot} results={results} />);
    const before = document.querySelector('.pl-cards').textContent;
    fireEvent.change(screen.getByLabelText(/Origin hub/), { target: { value: 'Mozambique' } });
    expect(document.querySelector('.pl-cards').textContent).toBe(before);
  });
});
