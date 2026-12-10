import { FAMILIES, formatCi } from '../data/loadResults.js';
import { INDEX_BY_CLASS, PROXY_INDEX, SCENARIO_ADJUSTMENTS } from '../data/scenarioOptions.js';

export const MODELS = [
  { key: 'persistence', label: 'Persistence', resultId: 'persistence', color: FAMILIES.persistence.color },
  { key: 'holt', label: 'Holt', resultId: 'holt', color: FAMILIES.holt.color },
  { key: 'lstm', label: 'LSTM', resultId: 'lstm_wf', color: FAMILIES.lstm.color },
  { key: 'timesfm', label: 'TimesFM', resultId: 'timesfm', color: FAMILIES.timesfm.color },
];

// Index used for a vessel class. proxy is true when the class has no index of its own in the file.
export function indexFor(vesselClass, snapshot) {
  const own = INDEX_BY_CLASS[vesselClass];
  if (own && snapshot.indices[own]) return { code: own, proxy: false, index: snapshot.indices[own] };
  return { code: PROXY_INDEX, proxy: true, index: snapshot.indices[PROXY_INDEX] };
}

// Forecast of every model at horizon h: { key, label, color, value, pct, p10?, p90?, pctLow?, pctHigh? }.
export function modelForecasts(index, h) {
  const last = index.last;
  const pct = (v) => ((v / last) - 1) * 100;
  return MODELS.map((m) => {
    const f = index.forecasts[m.key];
    if (!f) return null;
    if (m.key === 'timesfm') {
      const t = f[String(h)];
      return { ...m, value: t.median, pct: pct(t.median), p10: t.p10, p90: t.p90, pctLow: pct(t.p10), pctHigh: pct(t.p90) };
    }
    const v = f[String(h)];
    return { ...m, value: v, pct: pct(v) };
  }).filter(Boolean);
}

// Tested result for this index and horizon, from the results JSON (null if the index was not tested).
export function testedRow(results, code, key, h) {
  const m = MODELS.find((x) => x.key === key);
  const models = results.datasets[code]?.horizons?.[h]?.models;
  return models?.[m.resultId] ?? (key === 'lstm' ? models?.lstm_v3 : null) ?? null;
}

export function edgeStatus(row, key) {
  if (key === 'persistence') return 'baseline';
  if (!row || !row.ci) return 'not tested';
  return row.significantlyBetter ? 'significant' : 'not significant';
}

export const testedText = (row, key) => {
  if (key === 'persistence') return 'The baseline: 1.00\u00d7 by definition.';
  if (!row || row.ratio == null) return 'Not tested for this index.';
  const tick = row.ci && row.significantlyBetter ? ' \u2713' : '';
  return `${row.ratio.toFixed(2)}\u00d7 persistence${row.ci ? ` ${formatCi(row)}` : ''}${tick}`;
};

// Cargo cost change implied by a percent move: tonnes x rate x percent / 100.
export const costImpact = (cargoMt, rate, pct) => cargoMt * rate * pct / 100;

export function costRows(forecasts, cargoMt, rate) {
  return forecasts.map((f) => ({
    key: f.key, label: f.label, pct: f.pct,
    mid: costImpact(cargoMt, rate, f.pct),
    low: f.pctLow != null ? costImpact(cargoMt, rate, f.pctLow) : null,
    high: f.pctHigh != null ? costImpact(cargoMt, rate, f.pctHigh) : null,
  }));
}

// Separate scenario lines, never part of the model forecast.
export function scenarioLines(scenario, cargoMt, rate) {
  const base = cargoMt * rate;
  const c = SCENARIO_ADJUSTMENTS.congestion[scenario.congestion_level] ?? 1;
  const a = SCENARIO_ADJUSTMENTS.availability[scenario.availability_level] ?? 1;
  return [
    { key: 'congestion', label: `Port congestion: ${scenario.congestion_level}`, multiplier: c, amount: base * (c - 1) },
    { key: 'availability', label: `Vessel availability: ${scenario.availability_level}`, multiplier: a, amount: base * (a - 1) },
  ];
}

export function directionOf(pct) {
  if (Math.abs(pct) < 0.5) return 'flat';
  return pct > 0 ? 'up' : 'down';
}

export function plainRead(forecast, row) {
  const dir = directionOf(forecast.pct);
  const status = edgeStatus(row, forecast.key);
  const edge = status === 'baseline'
    ? 'Persistence is the baseline the others are measured against'
    : `At this horizon the model\u2019s edge over persistence is ${status}`;
  return { direction: dir, status, text: `Direction: ${dir}. ${edge}, so treat this as a scenario, not a prediction.` };
}
