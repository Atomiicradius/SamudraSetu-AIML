import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DATASET_FILES, DATASET_ORDER, normaliseAll } from '../data/loadResults.js';

vi.mock('./LazyExtras.jsx', () => ({
  ExplorerChart: () => null, ConeChart: () => null, WithFallback: ({ children }) => children,
}));

import Explorer from './Explorer.jsx';
import { Limitations, Method } from './Sections.jsx';

const pub = join(process.cwd(), 'public');
const raw = Object.fromEntries(DATASET_ORDER.map((id) => [id, JSON.parse(readFileSync(join(pub, DATASET_FILES[id]), 'utf8'))]));
const results = normaliseAll(raw);

afterEach(cleanup);

describe('explorer', () => {
  it('shows BDI 7-step MAE for persistence and TimesFM from the file', () => {
    const { container } = render(<Explorer results={results} />);
    const h = raw.bdi.horizons['7-Day'];
    const txt = container.textContent;
    expect(txt).toContain(h.persistence.mae.toFixed(results.datasets.bdi.digits));
    expect(txt).toContain(h.timesfm.mae.toFixed(results.datasets.bdi.digits));
  });

  it('has no duplicate macro row and shows the macro note on BDI', () => {
    const { container } = render(<Explorer results={results} />);
    expect(container.textContent).not.toMatch(/macro inputs \(exploratory\)/i);
    expect(container.textContent).toContain('Walk-forward selection rejected them');
  });

  it('switches dataset and horizon', () => {
    const { container } = render(<Explorer results={results} />);
    fireEvent.click(screen.getByRole('button', { name: results.datasets.bci.label }));
    fireEvent.click(screen.getByRole('button', { name: '30 steps' }));
    const h = raw.bci.horizons['30-Day'];
    expect(container.textContent).toContain(h.persistence.mae.toFixed(results.datasets.bci.digits));
    expect(container.textContent).not.toContain('Walk-forward selection rejected');
  });

  it('BPI and BHSI numbers on screen equal their files', () => {
    for (const id of ['bpi', 'bhsi']) {
      const { container } = render(<Explorer results={results} />);
      fireEvent.click(screen.getByRole('button', { name: results.datasets[id].label }));
      fireEvent.click(screen.getByRole('button', { name: '14 steps' }));
      const h = raw[id].horizons['14-Day'];
      const d = results.datasets[id].digits;
      expect(container.textContent).toContain(h.persistence.mae.toFixed(d));
      expect(container.textContent).toContain(h.timesfm.mae.toFixed(d));
      expect(container.textContent).toContain(h.timesfm.mae_ratio_vs_persistence.toFixed(2));
      cleanup();
    }
  });

  it('method and limitations render', () => {
    const { container } = render(<><Method results={results} /><Limitations /></>);
    expect(container.textContent).toContain('2,000 resamples');
    expect(container.textContent).toContain('blocks of 20');
  });
});

import { explorerModels, explorerOption } from './charts/explorerOption.js';

describe('explorer chart option', () => {
  it('plots each model ratio and interval from the file, and ticks only clear wins', () => {
    const d = results.datasets.bdi;
    const opt = explorerOption(d, 7);
    const data = opt.series[0].data;
    const models = explorerModels(d, 7);
    expect(data).toHaveLength(models.length);
    data.forEach((item, i) => {
      expect(item.value[1]).toBe(models[i].ratio);
      expect(item.value[5]).toBe(models[i].ci && models[i].significantlyBetter && models[i].ci[1] < 1 ? 1 : 0);
    });
    expect(opt.series[0].markLine.data[0].yAxis).toBe(1);
  });

  it('dims the other models when one is hovered', () => {
    const opt = explorerOption(results.datasets.bdi, 7, 'timesfm');
    const ops = opt.series[0].data.map((x) => x.value[4]);
    expect(ops.filter((o) => o === 1)).toHaveLength(1);
  });
});
