import { FAMILIES, HORIZONS, formatCi, formatRatio } from '../../data/loadResults.js';
import { AXIS, INK, LIME, axisLine, splitLine, tooltipStyle } from './theme.js';

const SHADE = { lstm_v3: '#BAE6FD' }; // same family colour, lighter, for the second LSTM
export const modelColor = (row) => SHADE[row.id] ?? FAMILIES[row.family].color;

// The models a dataset can show (everything but persistence, which is the 1.00x line).
export function explorerModels(dataset, horizon) {
  return Object.values(dataset.horizons[horizon].models).filter((m) => m.id !== 'persistence');
}

// One y range per dataset across all horizons, so the axis holds still while
// the horizon changes (or the race plays).
function range(dataset) {
  const vals = [1];
  for (const h of HORIZONS) {
    for (const m of explorerModels(dataset, h)) {
      if (m.ratio != null) vals.push(m.ratio, ...(m.ci ?? []));
    }
  }
  return { min: Math.min(...vals) * 0.9, max: Math.max(...vals) * 1.12 };
}

function render(params, api) {
  const xi = api.value(0);
  const r = api.value(1);
  const lo = api.value(2);
  const hi = api.value(3);
  const op = api.value(4);
  const sig = api.value(5) === 1;
  const hasCi = api.value(6) === 1;
  const color = api.visual('color');
  const [cx, y] = api.coord([xi, r]);
  const y1 = api.coord([xi, 1])[1];
  const yLo = api.coord([xi, lo])[1];
  const yHi = api.coord([xi, hi])[1];
  const tr = { transition: ['shape', 'style'] };
  const wh = { stroke: INK, lineWidth: 1.6, opacity: hasCi ? op : 0 };
  return {
    type: 'group',
    children: [
      { type: 'line', ...tr, shape: { x1: cx, y1, x2: cx, y2: y }, style: { stroke: color, lineWidth: 4, opacity: op * 0.85, lineCap: 'round' }, enterFrom: { shape: { y2: y1 } } },
      { type: 'line', ...tr, shape: { x1: cx, y1: yLo, x2: cx, y2: yHi }, style: wh, enterFrom: { shape: { y1: y1, y2: y1 }, style: { opacity: 0 } } },
      { type: 'line', ...tr, shape: { x1: cx - 6, y1: yLo, x2: cx + 6, y2: yLo }, style: wh },
      { type: 'line', ...tr, shape: { x1: cx - 6, y1: yHi, x2: cx + 6, y2: yHi }, style: wh },
      { type: 'circle', ...tr, shape: { cx, cy: y, r: 9 }, style: { fill: color, opacity: op }, enterFrom: { shape: { cy: y1 }, style: { opacity: 0 } } },
      { type: 'circle', ...tr, shape: { cx, cy: y, r: 15 }, style: { fill: 'none', stroke: LIME, lineWidth: 2.4, opacity: sig ? op : 0 } },
    ],
  };
}

export function explorerOption(dataset, horizon, hoverId = null) {
  const models = explorerModels(dataset, horizon);
  const r = range(dataset);
  const data = models.map((m, xi) => {
    const ci = m.ci ?? [m.ratio, m.ratio];
    const tick = m.ci && m.significantlyBetter && m.ci[1] < 1;
    return {
      value: [xi, m.ratio, ci[0], ci[1], hoverId && hoverId !== m.id ? 0.25 : 1, tick ? 1 : 0, m.ci ? 1 : 0],
      itemStyle: { color: modelColor(m) },
      meta: { id: m.id, name: m.label, mae: `${m.mae.toFixed(dataset.digits)} ${dataset.unit}`, ratio: m.ratio, ci: m.ci ? formatCi(m) : '', tick },
    };
  });
  return {
    animationDuration: 1000, animationDurationUpdate: 650, animationEasing: 'cubicOut', animationDelay: (i) => i * 120,
    grid: { left: 56, right: 24, top: 24, bottom: 44 },
    tooltip: {
      ...tooltipStyle, trigger: 'item',
      formatter: (prm) => {
        const m = prm.data.meta;
        return `<b>${m.name}</b><br/>MAE ${m.mae}<br/>${formatRatio(m.ratio, 2)} persistence${m.ci ? ` ${m.ci}` : ''}${m.tick ? '<br/>\u2713 whole interval below 1.00' : ''}`;
      },
    },
    xAxis: { id: 'x', type: 'category', data: models.map((m) => m.label), axisLine, axisTick: { show: false }, axisLabel: { color: AXIS, interval: 0, fontSize: 11 } },
    yAxis: {
      id: 'y', type: 'log', min: r.min, max: r.max, splitLine, name: 'MAE vs persistence', nameTextStyle: { color: AXIS, align: 'left' },
      axisLabel: { color: AXIS, formatter: (v) => `${Number(v.toPrecision(2))}\u00d7` },
    },
    series: [
      {
        id: 'models', name: 'Models', type: 'custom', coordinateSystem: 'cartesian2d', renderItem: render, data, z: 3,
        markLine: {
          silent: true, symbol: 'none', animation: false, label: { formatter: 'persistence 1.00\u00d7', color: INK, position: 'insideStartTop', fontSize: 11 },
          lineStyle: { color: FAMILIES.persistence.color, type: 'dashed', width: 2 }, data: [{ yAxis: 1 }],
        },
      },
    ],
  };
}
