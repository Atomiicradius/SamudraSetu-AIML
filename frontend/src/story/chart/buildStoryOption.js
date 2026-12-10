import { FAMILIES, HORIZONS, formatCi, formatRatio } from '../../data/loadResults.js';
import { AXIS, INK, LIME, axisLine, splitLine, tooltipStyle } from '../charts/theme.js';

// Pure option builder for the one persistent chart on the story page.
// Series ids are stable across chapters so ECharts morphs the same element
// from one chapter to the next instead of cutting.

export const MODELS = {
  leaky: { id: 'lstm_leaky', name: 'First LSTM (leaky)', color: FAMILIES.leaky.color },
  holt: { id: 'holt', name: 'Holt', color: FAMILIES.holt.color },
  v2: { id: 'lstm_v2', name: 'LSTM v2', color: FAMILIES.lstm.color },
  v3: { id: 'lstm_v3', name: 'LSTM v3', color: '#BAE6FD' },
  lstm: { id: 'lstm_wf', name: 'LSTM', color: FAMILIES.lstm.color },
  timesfm: { id: 'timesfm', name: 'TimesFM', color: FAMILIES.timesfm.color },
};

// The LSTM row to show in the heat-map for each dataset (the final model of that experiment).
const HEAT_LSTM = { simulated: 'lstm_v2', bdry: 'lstm_v3', bdi: 'lstm_wf', bci: 'lstm_wf', bpi: 'lstm_wf', bhsi: 'lstm_wf' };

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const ease = (t) => 1 - (1 - clamp01(t)) ** 3;

// Chapter -> panels. A panel is one dataset drawn in one grid.
export function panelsFor(chapter, p) {
  switch (chapter) {
    case 0: return { phase: 'c0', g: ease((p - 0.45) / 0.4), panels: [{ dataset: 'simulated', keys: ['leaky'], suffix: '' }] };
    case 1:
      return p < 0.5
        ? { phase: 'c1a', g: ease(p / 0.4), panels: [{ dataset: 'simulated', keys: ['holt', 'v2', 'timesfm'], suffix: '' }] }
        : { phase: 'c1b', g: 1, panels: [{ dataset: 'bdry', keys: ['holt', 'v2', 'v3', 'timesfm'], suffix: '' }] };
    case 2:
      return { phase: 'c2', g: 1, grow: { lstm: ease(p / 0.5) }, panels: [{ dataset: 'bdi', keys: ['holt', 'lstm', 'timesfm'], suffix: '' }] };
    case 3:
      return {
        phase: 'c3', g: 1, grow: { '@bci': ease(p / 0.5) },
        panels: [
          { dataset: 'bdi', keys: ['holt', 'lstm', 'timesfm'], suffix: '' },
          { dataset: 'bci', keys: ['holt', 'lstm', 'timesfm'], suffix: '@bci' },
        ],
      };
    default: return { phase: 'c4', mode: 'heat' };
  }
}

const highlightsHorizon = (chapter) => chapter === 2 || chapter === 3;

const growFor = (cfg, key, suffix) => {
  if (cfg.grow && cfg.grow[key] != null) return cfg.grow[key];
  if (cfg.grow && cfg.grow[suffix] != null && suffix) return cfg.grow[suffix];
  return cfg.g;
};

const scaleRatio = (r, g) => Math.exp(Math.log(r) * g);

function rowOf(results, dataset, h, modelKey) {
  return results.datasets[dataset].horizons[h]?.models?.[MODELS[modelKey].id] ?? null;
}

function tooltipHtml(meta) {
  const sig = meta.sig ? ' \u2713 whole interval below 1.00' : '';
  return [
    `<b>${meta.name}</b> \u00b7 ${meta.dataset}`,
    `${meta.h} steps`,
    `MAE ${meta.mae}`,
    `${formatRatio(meta.ratio, 2)} persistence${meta.ci ? ` ${meta.ci}` : ''}${sig}`,
  ].join('<br/>');
}

function renderBar(params, api) {
  const xi = api.value(0);
  const rg = api.value(1);
  const lo = api.value(2);
  const hi = api.value(3);
  const slot = api.value(4);
  const count = api.value(5);
  const op = api.value(6);
  const sig = api.value(7) === 1;
  const hasCi = api.value(8) === 1;
  const color = api.visual('color');
  const band = api.size([1, 0])[0];
  const bw = Math.max(6, Math.min(40, (band * 0.72) / count));
  const cx = api.coord([xi, 1])[0] + (slot - (count - 1) / 2) * bw * 1.18;
  const y1 = api.coord([xi, 1])[1];
  const y2 = api.coord([xi, rg])[1];
  const yLo = api.coord([xi, lo])[1];
  const yHi = api.coord([xi, hi])[1];
  const tr = { transition: ['shape', 'style'] };
  const wh = { stroke: INK, lineWidth: 1.6, opacity: hasCi ? op : 0 };
  return {
    type: 'group',
    children: [
      { type: 'rect', ...tr, shape: { x: cx - bw / 2, y: Math.min(y1, y2), width: bw, height: Math.max(1.5, Math.abs(y2 - y1)), r: [3, 3, 3, 3] }, style: { fill: color, opacity: op }, enterFrom: { style: { opacity: 0 } }, leaveTo: { style: { opacity: 0 } } },
      { type: 'line', ...tr, shape: { x1: cx, y1: yLo, x2: cx, y2: yHi }, style: wh },
      { type: 'line', ...tr, shape: { x1: cx - 5, y1: yLo, x2: cx + 5, y2: yLo }, style: wh },
      { type: 'line', ...tr, shape: { x1: cx - 5, y1: yHi, x2: cx + 5, y2: yHi }, style: wh },
      { type: 'circle', ...tr, shape: { cx, cy: y2, r: 12 }, style: { fill: 'none', stroke: LIME, lineWidth: 2.2, opacity: sig ? op : 0 } },
      { type: 'text', ...tr, style: { x: cx, y: Math.min(y2, yHi) - 20, text: '\u2713', fill: LIME, fontSize: 13, fontWeight: 700, textAlign: 'center', opacity: sig ? op : 0 } },
    ],
  };
}

function barSeries({ results, panel, cfg, axisIndex, hover, hiIdx }) {
  const dataset = results.datasets[panel.dataset];
  return panel.keys.map((key, slot) => {
    const model = MODELS[key];
    const id = `${key}${panel.suffix}`;
    const g = growFor(cfg, key, panel.suffix);
    const data = HORIZONS.map((h, xi) => {
      const row = rowOf(results, panel.dataset, h, key);
      if (!row || row.ratio == null) return { value: [xi, 1, 1, 1, slot, panel.keys.length, 0, 0, 0] };
      const ci = row.ci ?? [row.ratio, row.ratio];
      const dim = (hover && hover !== id && hover !== key) || (hiIdx != null && hiIdx !== xi);
      return {
        value: [xi, scaleRatio(row.ratio, g), scaleRatio(ci[0], g), scaleRatio(ci[1], g), slot, panel.keys.length, dim ? 0.22 : 1, row.significantlyBetter && g > 0.98 ? 1 : 0, row.ci ? 1 : 0],
        meta: { name: model.name, dataset: dataset.label, h, mae: `${row.mae.toFixed(dataset.digits)} ${dataset.unit}`, ratio: row.ratio, ci: row.ci ? formatCi(row) : '', sig: row.significantlyBetter },
      };
    });
    return {
      id, name: model.name, type: 'custom', xAxisIndex: axisIndex, yAxisIndex: axisIndex, coordinateSystem: 'cartesian2d',
      itemStyle: { color: model.color }, renderItem: renderBar, data, z: 3,
      tooltip: { ...tooltipStyle, trigger: 'item', formatter: (prm) => tooltipHtml(prm.data.meta) },
    };
  });
}

// y range that fits every ratio and interval a panel will ever show, so the
// axis does not jump while a chapter scrubs.
function yRange(results, panel) {
  const vals = [1];
  for (const h of HORIZONS) {
    for (const key of panel.keys) {
      const row = rowOf(results, panel.dataset, h, key);
      if (row?.ratio != null) vals.push(row.ratio, ...(row.ci ?? []));
    }
  }
  return { min: Math.min(...vals) * 0.93, max: Math.max(...vals) * 1.1 };
}

function persistenceLine(axisIndex) {
  return {
    id: `persistence${axisIndex}`, name: 'Persistence', type: 'line', xAxisIndex: axisIndex, yAxisIndex: axisIndex, data: [], silent: true,
    markLine: {
      silent: true, symbol: 'none', animation: false, label: { show: false },
      lineStyle: { color: FAMILIES.persistence.color, type: 'dashed', width: 2 }, data: [{ yAxis: 1 }],
    },
  };
}

// ---- heat-map for the last chapter ----
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mix = (a, b, t) => `rgb(${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * clamp01(t))).join(',')})`;
export function heatColor(ratio) {
  if (ratio >= 0.98 && ratio <= 1.02) return '#334155';
  return ratio < 1 ? mix('#334155', '#C6F432', (1 - ratio) / 0.08) : mix('#334155', '#F87171', (ratio - 1) / 0.4);
}

export function heatRows(results) {
  const rows = [];
  for (const id of ['simulated', 'bdry', 'bdi', 'bci', 'bpi', 'bhsi']) {
    const d = results.datasets[id];
    rows.push({ dataset: d, key: HEAT_LSTM[id], label: `${d.shortLabel} \u00b7 LSTM` });
    rows.push({ dataset: d, key: 'timesfm', label: `${d.shortLabel} \u00b7 TimesFM` });
  }
  return rows;
}

function renderCell(params, api) {
  const xi = api.value(0);
  const yi = api.value(1);
  const ratio = api.value(2);
  const sig = api.value(3) === 1;
  const [w, h] = api.size([1, 1]);
  const [x, y] = api.coord([xi, yi]);
  const fill = heatColor(ratio);
  const dark = ratio < 0.96 || ratio > 1.2;
  return {
    type: 'group',
    children: [
      { type: 'rect', shape: { x: x - w / 2 + 2, y: y - h / 2 + 2, width: w - 4, height: h - 4, r: 7 }, style: { fill, stroke: sig ? '#FFFFFF' : 'rgba(0,0,0,0)', lineWidth: sig ? 3 : 0 }, enterFrom: { style: { opacity: 0 } } },
      { type: 'text', style: { x, y, text: `${ratio.toFixed(2)}${sig ? ' \u2713' : ''}`, fill: dark ? '#07101f' : INK, fontSize: 12, fontWeight: sig ? 700 : 500, textAlign: 'center', textVerticalAlign: 'middle' }, enterFrom: { style: { opacity: 0 } } },
    ],
  };
}

function heatOption(results, narrow) {
  const rows = heatRows(results);
  const data = [];
  rows.forEach((r, yi) => HORIZONS.forEach((h, xi) => {
    const row = r.dataset.horizons[h]?.models?.[r.key];
    if (!row || row.ratio == null) return;
    data.push({
      value: [xi, yi, row.ratio, row.significantlyBetter ? 1 : 0],
      meta: { name: r.label, h, ratio: row.ratio, ci: row.ci ? formatCi(row) : '', sig: row.significantlyBetter },
    });
  }));
  return {
    legend: { show: false },
    title: [],
    grid: [{ id: 'hg', left: narrow ? 108 : 128, right: 12, top: 30, bottom: 12 }],
    xAxis: [{ id: 'hx', type: 'category', position: 'top', data: HORIZONS.map((h) => (narrow ? String(h) : `${h} steps`)), axisLine, axisTick: { show: false }, axisLabel: { color: AXIS, interval: 0 } }],
    yAxis: [{ id: 'hy', type: 'category', inverse: true, data: rows.map((r) => r.label), axisLine, axisTick: { show: false }, axisLabel: { color: AXIS, fontSize: 11 } }],
    tooltip: { ...tooltipStyle, trigger: 'item', formatter: (prm) => {
      const m = prm.data.meta;
      return `<b>${m.name}</b><br/>${m.h} steps<br/>${formatRatio(m.ratio, 2)} persistence${m.ci ? ` ${m.ci}` : ''}${m.sig ? '<br/>\u2713 whole interval below 1.00' : ''}`;
    } },
    series: [{
      id: 'heat', type: 'custom', coordinateSystem: 'cartesian2d', data, renderItem: renderCell,
      animationDuration: 500, animationDelay: (idx) => idx * 55, animationEasing: 'cubicOut',
    }],
  };
}

export function buildStoryOption({ chapter, p, results, hover = null, horizonIdx = null, selected = {}, narrow = false }) {
  const cfg = panelsFor(chapter, p);
  if (cfg.mode === 'heat') return { phase: cfg.phase, mode: 'heat', option: heatOption(results, narrow) };
  const hiIdx = highlightsHorizon(chapter) ? horizonIdx : null;
  const double = cfg.panels.length === 2;
  const grid = double
    ? [{ id: 'g0', left: narrow ? 38 : 46, right: '53%', top: 56, bottom: 30 }, { id: 'g1', left: '56%', right: 8, top: 56, bottom: 30 }]
    : [{ id: 'g0', left: 50, right: 14, top: 56, bottom: 30 }];
  const xAxis = []; const yAxis = []; const series = []; const names = [];
  cfg.panels.forEach((panel, i) => {
    const r = yRange(results, panel);
    xAxis.push({ id: `x${i}`, gridIndex: i, type: 'category', data: HORIZONS.map((h) => (narrow ? String(h) : `${h} steps`)), axisLine, axisTick: { show: false }, axisLabel: { color: AXIS, fontSize: 11, interval: 0 } });
    yAxis.push({
      id: `y${i}`, gridIndex: i, type: 'log', min: r.min, max: r.max, splitLine,
      axisLabel: { color: AXIS, fontSize: 11, formatter: (v) => `${Number(v.toPrecision(2))}\u00d7` },
    });
    series.push(persistenceLine(i), ...barSeries({ results, panel, cfg, axisIndex: i, hover, hiIdx }));
    panel.keys.forEach((k) => { if (!names.includes(MODELS[k].name)) names.push(MODELS[k].name); });
  });
  return {
    phase: cfg.phase, mode: 'ratio',
    option: {
      grid, xAxis, yAxis, series,
      title: cfg.panels.map((panel, i) => ({
        id: `t${i}`, text: narrow && double ? results.datasets[panel.dataset].shortLabel : results.datasets[panel.dataset].label, left: double ? (i === 0 ? 46 : '56%') : 50, top: 26,
        textStyle: { color: INK, fontFamily: 'Space Grotesk, Inter, sans-serif', fontSize: 13, fontWeight: 600 },
      })),
      legend: { id: 'lg', top: 0, left: 'center', icon: 'roundRect', itemWidth: 14, itemHeight: 8, textStyle: { color: AXIS, fontSize: 12 }, data: names, selected },
      tooltip: { ...tooltipStyle, trigger: 'item' },
    },
  };
}

// Numbers shown next to the horizon scrubber, read straight from the results.
export function horizonReadout(results, chapter, h) {
  const cfg = panelsFor(chapter, 1);
  if (!cfg.panels) return [];
  return cfg.panels.flatMap((panel) => panel.keys.map((key) => {
    const row = rowOf(results, panel.dataset, h, key);
    return row ? { dataset: results.datasets[panel.dataset].shortLabel, name: MODELS[key].name, color: MODELS[key].color, ratio: row.ratio, ci: row.ci ? formatCi(row) : '', sig: row.significantlyBetter } : null;
  }).filter(Boolean));
}
