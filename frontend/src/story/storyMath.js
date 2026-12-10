import { HORIZONS, countIntervalComparisons, significantWins } from '../data/loadResults.js';

// Pure helpers: every figure in the chapters is derived here from the results
// files, so tests can compare the page with the JSON.
export const rowAt = (dataset, h, id) => dataset.horizons[h]?.models?.[id] ?? null;
export const ratioAt = (dataset, h, id) => rowAt(dataset, h, id)?.ratio ?? null;

export function ratioRange(dataset, id) {
  const values = HORIZONS.map((h) => ratioAt(dataset, h, id)).filter((v) => v != null);
  return { min: Math.min(...values), max: Math.max(...values) };
}

export const percentBelow = (ratio) => (1 - ratio) * 100; // positive = better than persistence

export function biasShareRange(facts) {
  const values = Object.values(facts.diagnosis_bdry.bias_share_of_test_mse).map((v) => v * 100);
  return { min: Math.min(...values), max: Math.max(...values) };
}

export const allAboveOne = (dataset, id) => HORIZONS.every((h) => (ratioAt(dataset, h, id) ?? 0) > 1);

export function winsFor(dataset, id) {
  return significantWins(dataset).filter((w) => w.row.id === id).map((w) => w.horizon);
}

export const anyWinBeyond = (dataset, horizon) => significantWins(dataset).some((w) => w.horizon > horizon);


// The three numbers on the home page, all derived from the results files.
export function headlineStats(results) {
  const datasets = Object.values(results.datasets);
  let best = null;
  let wins = 0;
  for (const dataset of datasets) {
    for (const w of significantWins(dataset)) {
      wins += 1;
      if (!best || w.row.ratio < best.row.ratio) best = { ...w, dataset };
    }
  }
  return {
    leakyWorst: ratioRange(results.datasets.simulated, 'lstm_leaky').max,
    best, // { horizon, row, dataset } or null
    wins,
    comparisons: countIntervalComparisons(results.datasets),
  };
}
