// Loads and normalises the evaluation JSON files in public/ into one shape.
// Every number shown by the story and the explorer must come from here.
//
// normalised = {
//   datasets: { [id]: Dataset },        // ids: simulated, bdry, bdi, bci, bpi, bhsi
//   order: ['simulated', 'bdry', 'bdi', 'bci', 'bpi', 'bhsi'],
// }
// Dataset = {
//   id, label, shortLabel, target, unit, unitLong, digits, nTestWindows,
//   testOrigins: { first, last } | null, hasCi, note,
//   macro: { inputs, loss, shrinkage } | null,      // BDI only
//   horizons: { 7: { models: { [modelId]: ModelRow } }, 14: ..., 30: ..., 60: ... },
// }
// ModelRow = { id, label, family, mae, rmse, ratio, ci, significantlyBetter,
//   significantlyWorse, direction, coverage, coverageCalibrated, bandWidth,
//   bandWidthCalibrated, calibrationK }
// ci is [low, high] or null (null where no bootstrap was run).

export const HORIZONS = [7, 14, 30, 60];

export const FAMILIES = {
  persistence: { label: 'Persistence', color: '#E6EDF7', dashed: true },
  holt: { label: 'Holt', color: '#64748B', dashed: false },
  lstm: { label: 'LSTM', color: '#7DD3FC', dashed: false },
  timesfm: { label: 'TimesFM', color: '#C6F432', dashed: false },
  leaky: { label: 'First LSTM (leaky)', color: '#F87171', dashed: false },
};

// raw JSON key -> { id, label, family }. Keys not listed here are ignored
// (for example the exploratory macro row, which is reported as a note).
const MODEL_MAP = {
  persistence: { id: 'persistence', label: 'Persistence', family: 'persistence' },
  holt: { id: 'holt', label: 'Holt', family: 'holt' },
  'persistence+drift': { id: 'drift', label: 'Persistence + drift', family: 'persistence' },
  'lstm (old)': { id: 'lstm_leaky', label: 'First LSTM (leaky)', family: 'leaky' },
  lstm_v2: { id: 'lstm_v2', label: 'LSTM v2', family: 'lstm' },
  lstm_v3: { id: 'lstm_v3', label: 'LSTM v3', family: 'lstm' },
  lstm_wf: { id: 'lstm_wf', label: 'LSTM', family: 'lstm' },
  timesfm: { id: 'timesfm', label: 'TimesFM', family: 'timesfm' },
};

const DATASET_META = {
  simulated: {
    file: 'course_eval_results.json',
    label: 'Simulated route series',
    shortLabel: 'Simulated',
    target: 'Simulated freight, a seeded random walk',
    unit: 'USD/MT',
    unitLong: 'US dollars per tonne (simulated)',
    digits: 3,
    note: 'Simulated control series. Nothing can beat persistence on a random walk, on average.',
  },
  bdry: {
    file: 'real_eval_results.json',
    label: 'Real market (BDRY ETF)',
    shortLabel: 'BDRY',
    target: 'BDRY dry-bulk freight ETF, a stand-in for freight',
    unit: 'USD/share',
    unitLong: 'US dollars per ETF share',
    digits: 3,
    note: 'Traded ETF price used as a stand-in for freight. It is not a route quote in USD/MT.',
  },
  bdi: {
    file: 'bdi_eval_results.json',
    label: 'Real index (Baltic Dry Index)',
    shortLabel: 'BDI',
    target: 'Baltic Dry Index',
    unit: 'points',
    unitLong: 'index points',
    digits: 1,
    note: 'An assessed index in points, not a traded price or a route rate.',
  },
  bci: {
    file: 'bci_eval_results.json',
    label: 'Real index (Baltic Capesize)',
    shortLabel: 'BCI',
    target: 'Baltic Capesize Index',
    unit: 'points',
    unitLong: 'index points',
    digits: 1,
    note: 'An assessed index in points. The data ends in March 2025 and the index was negative in early 2020, so percentage errors are not shown.',
  },
  bpi: {
    file: 'bpi_eval_results.json',
    label: 'Real index (Baltic Panamax)',
    shortLabel: 'BPI',
    target: 'Baltic Panamax Index',
    unit: 'points',
    unitLong: 'index points',
    digits: 1,
    note: 'An assessed index in points for Panamax vessels. The data ends in March 2025.',
  },
  bhsi: {
    file: 'bhsi_eval_results.json',
    label: 'Real index (Baltic Handysize)',
    shortLabel: 'BHSI',
    target: 'Baltic Handysize Index',
    unit: 'points',
    unitLong: 'index points',
    digits: 1,
    note: 'An assessed index in points for Handysize vessels. The data ends in March 2025.',
  },
};

export const DATASET_ORDER = ['simulated', 'bdry', 'bdi', 'bci', 'bpi', 'bhsi'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const num = (v) => (isNum(v) ? v : null);

function normaliseRow(map, m, persistenceMae) {
  const ratio = isNum(m.mae_ratio_vs_persistence)
    ? m.mae_ratio_vs_persistence
    : isNum(persistenceMae) && persistenceMae > 0
      ? m.mae / persistenceMae
      : null;
  return {
    ...map,
    mae: num(m.mae),
    rmse: num(m.rmse),
    ratio,
    ci: Array.isArray(m.mae_ratio_ci95) ? [m.mae_ratio_ci95[0], m.mae_ratio_ci95[1]] : null,
    significantlyBetter: Boolean(m.significantly_better),
    significantlyWorse: Boolean(m.significantly_worse),
    direction: num(m.directional_accuracy_pct), // percent, null = no direction (persistence)
    coverage: num(m.p10_p90_coverage_pct),
    coverageCalibrated: num(m.p10_p90_coverage_calibrated_pct),
    bandWidth: num(m.p10_p90_band_width),
    bandWidthCalibrated: num(m.p10_p90_band_width_calibrated),
    calibrationK: num(m.calibration_k),
  };
}

// Pure function: raw JSON payload -> Dataset. Exported so tests can run it on the
// files without a browser.
export function normaliseDataset(id, raw) {
  const meta = DATASET_META[id];
  if (!meta || !raw || typeof raw !== 'object' || !raw.horizons) {
    throw new Error(`Results for "${id}" are missing or malformed`);
  }
  const horizons = {};
  for (const h of HORIZONS) {
    const block = raw.horizons[`${h}-Day`];
    if (!block) continue;
    const persistenceMae = block.persistence?.mae;
    const models = {};
    for (const [key, map] of Object.entries(MODEL_MAP)) {
      if (block[key]) models[map.id] = normaliseRow(map, block[key], persistenceMae);
    }
    horizons[h] = { models };
  }
  const macro = raw.lstm_macro?.chosen
    ? { inputs: raw.lstm_macro.chosen.inputs, loss: raw.lstm_macro.chosen.loss, shrinkage: raw.lstm_macro.chosen.shrinkage }
    : null;
  return {
    id,
    label: meta.label,
    shortLabel: meta.shortLabel,
    target: meta.target,
    unit: meta.unit,
    unitLong: meta.unitLong,
    digits: meta.digits,
    note: meta.note,
    nTestWindows: num(raw.n_test_windows),
    testOrigins: raw.test_origins ? { first: raw.test_origins.first, last: raw.test_origins.last } : null,
    hasCi: Object.values(horizons).some((h) => Object.values(h.models).some((m) => m.ci)),
    macro,
    protocol: {
      trainFrac: num(raw.split?.train_frac),
      valFrac: num(raw.split?.val_frac),
      purgeRows: num(raw.split?.purge_rows) ?? num(raw.timesfm_calibration?.purge_rows),
      bootstrapBlock: num(raw.bootstrap?.block_length),
      bootstrapResamples: num(raw.bootstrap?.resamples),
    },
    lstmV3: raw.lstm_v3
      ? { loss: raw.lstm_v3.loss, inputs: raw.lstm_v3.inputs, shrinkage: raw.lstm_v3.shrinkage_per_horizon }
      : null,
    horizons,
  };
}

export function normaliseAll(rawById) {
  const datasets = {};
  for (const id of DATASET_ORDER) datasets[id] = normaliseDataset(id, rawById[id]);
  return { datasets, order: DATASET_ORDER };
}

let cache = null;

export function loadResults(baseUrl = import.meta.env?.BASE_URL ?? '/') {
  if (cache) return cache;
  cache = Promise.all(
    DATASET_ORDER.map(async (id) => {
      const response = await fetch(`${baseUrl}${DATASET_META[id].file}`);
      if (!response.ok) throw new Error(`${DATASET_META[id].file}: HTTP ${response.status}`);
      return [id, await response.json()];
    }),
  )
    .then((pairs) => normaliseAll(Object.fromEntries(pairs)))
    .catch((error) => {
      cache = null; // allow a retry
      throw error;
    });
  return cache;
}

export const DATASET_FILES = Object.fromEntries(DATASET_ORDER.map((id) => [id, DATASET_META[id].file]));

// ---- display helpers (formatting only; never change a value) ----

// "0.97x" style ratio.
export const formatRatio = (ratio, digits = 2) => (isNum(ratio) ? `${ratio.toFixed(digits)}\u00d7` : '-');

// Interval text. Uses three decimals when the upper bound is marked as below
// 1.0 but would otherwise print as 1.00, so the tick never looks wrong.
export function formatCi(row) {
  if (!row?.ci) return '';
  const upperRoundsToOne = row.ci[1] < 1 && row.ci[1].toFixed(2) === '1.00';
  const d = upperRoundsToOne ? 3 : 2;
  return `[${row.ci[0].toFixed(d)}, ${row.ci[1].toFixed(d)}]`;
}

// All model rows that were compared with persistence using a bootstrap interval.
export function significantWins(dataset) {
  const wins = [];
  for (const h of HORIZONS) {
    for (const row of Object.values(dataset.horizons[h]?.models ?? {})) {
      if (row.significantlyBetter) wins.push({ horizon: h, row });
    }
  }
  return wins;
}

// Number of (model, horizon) comparisons with persistence that carry an interval.
export function countIntervalComparisons(datasets) {
  let n = 0;
  for (const d of Object.values(datasets)) {
    for (const h of HORIZONS) {
      for (const row of Object.values(d.horizons[h]?.models ?? {})) {
        if (row.ci) n += 1;
      }
    }
  }
  return n;
}
