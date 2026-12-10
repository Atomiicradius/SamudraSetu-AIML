import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DATASET_FILES, DATASET_ORDER, normaliseAll } from '../data/loadResults.js';
import { headlineStats } from './storyMath.js';

vi.mock('./LazyChart.jsx', () => ({ LazyRatioChart: () => null, LazyCoverageChart: () => null }));
vi.mock('./useStoryData.js', async () => {
  const { readFileSync: rf } = await import('node:fs');
  const { join: j } = await import('node:path');
  const { normaliseAll: na, DATASET_ORDER: order, DATASET_FILES: files } = await import('../data/loadResults.js');
  const raw = Object.fromEntries(order.map((id) => [id, JSON.parse(rf(j(process.cwd(), 'public', files[id]), 'utf8'))]));
  return { useStoryData: () => ({ results: na(raw), facts: {}, error: null }) };
});

import Home from '../pages/Home.jsx';

afterEach(cleanup);

const raw = Object.fromEntries(DATASET_ORDER.map((id) => [id, JSON.parse(readFileSync(join(process.cwd(), 'public', DATASET_FILES[id]), 'utf8'))]));
const results = normaliseAll(raw);

describe('home headline numbers', () => {
  it('equal values derived from the JSON', () => {
    const s = headlineStats(results);
    const { container } = render(<MemoryRouter><Home /></MemoryRouter>);
    const txt = container.textContent.replace(/\s+/g, ' ');
    expect(txt).toContain(`${s.leakyWorst.toFixed(1)}×`);
    expect(txt).toContain(`${s.best.row.ratio.toFixed(2)}×`);
    expect(txt).toContain(`of ${s.comparisons} comparisons`);
    expect(s.wins).toBeGreaterThan(0);
  });
});
