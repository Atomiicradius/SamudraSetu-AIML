import { HORIZONS, significantWins } from '../data/loadResults.js';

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
