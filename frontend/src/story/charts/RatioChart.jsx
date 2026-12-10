import { FAMILIES, HORIZONS, formatCi, formatRatio } from '../../data/loadResults.js';
import EChart from './EChart.jsx';
import { AXIS, GRID_LINE, axisLine, splitLine, tooltipStyle } from './theme.js';

// MAE as a multiple of persistence (log axis), one line per model, x = horizon.
// models: [{ id, label, family, color? }] picks rows from dataset.horizons[h].models.
// Points with an interval get a whisker; a tick is drawn only when the whole
// interval is below 1.0.
export default function RatioChart({ dataset, models, height = 340, label, morph = false }) {
  const series = [];
  const values = [];
  for (const m of models) {
    const color = m.color ?? FAMILIES[m.family].color;
    const rows = HORIZONS.map((h) => dataset.horizons[h]?.models?.[m.id] ?? null);
    const data = rows.map((r) => (r && r.ratio != null ? r.ratio : null));
    data.forEach((v) => v != null && values.push(v));
    series.push({
      id: m.id, name: m.label, type: 'line', data, symbolSize: 9, lineStyle: { width: 3, color },
      itemStyle: { color }, smooth: false, animationDelay: series.length * 180, emphasis: { focus: 'series', lineStyle: { width: 5 }, scale: 1.4 }, blur: { lineStyle: { opacity: 0.15 }, itemStyle: { opacity: 0.15 } }, animationEasing: 'cubicOut',
    });
    const whiskers = rows.map((r, i) => (r?.ci ? [i, r.ci[0], r.ci[1]] : null)).filter(Boolean);
    whiskers.forEach((w) => values.push(w[1], w[2]));
    if (whiskers.length) {
      series.push({
        id: `${m.id}:ci`, name: `${m.label} 95% interval`, type: 'custom', data: whiskers, z: 1, silent: true, tooltip: { show: false },
        renderItem: (params, api) => {
          const x = api.coord([api.value(0), api.value(1)]);
          const lo = api.coord([api.value(0), api.value(1)]);
          const hi = api.coord([api.value(0), api.value(2)]);
          return {
            type: 'group',
            children: [
              { type: 'line', shape: { x1: lo[0], y1: lo[1], x2: hi[0], y2: hi[1] }, style: { stroke: color, lineWidth: 2, opacity: 0.55 } },
              { type: 'line', shape: { x1: x[0] - 6, y1: lo[1], x2: x[0] + 6, y2: lo[1] }, style: { stroke: color, lineWidth: 2, opacity: 0.55 } },
              { type: 'line', shape: { x1: x[0] - 6, y1: hi[1], x2: x[0] + 6, y2: hi[1] }, style: { stroke: color, lineWidth: 2, opacity: 0.55 } },
            ],
          };
        },
      });
    }
  }
  const lo = Math.min(1, ...values);
  const hi = Math.max(1, ...values);
  const option = {
    animationDuration: 1400,
    grid: { left: 52, right: 96, top: 36, bottom: 40 },
    legend: { top: 0, textStyle: { color: AXIS }, data: models.map((m) => m.label), icon: 'roundRect' },
    tooltip: {
      ...tooltipStyle, trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: GRID_LINE } },
      formatter: (params) => {
        const i = params[0].dataIndex;
        const h = HORIZONS[i];
        const lines = models.map((m) => {
          const r = dataset.horizons[h]?.models?.[m.id];
          return r ? `${m.label}: ${formatRatio(r.ratio, 2)} ${formatCi(r)}` : null;
        }).filter(Boolean);
        return [`<b>${h} steps</b>`, ...lines].join('<br/>');
      },
    },
    xAxis: { type: 'category', data: HORIZONS.map((h) => `${h} steps`), axisLine, axisLabel: { color: AXIS } },
    yAxis: {
      type: 'log', min: lo * 0.9, max: hi * 1.1, axisLabel: { color: AXIS, formatter: (v) => `${Number(v.toPrecision(2))}\u00d7` },
      splitLine,
    },
    series: [
      ...series,
      {
        name: 'Persistence (1.00\u00d7)', type: 'line', data: [], silent: true,
        markLine: {
          silent: true, symbol: 'none', animation: false, label: { formatter: 'persistence\n1.00\u00d7', color: '#E6EDF7', position: 'end', align: 'left' },
          lineStyle: { color: FAMILIES.persistence.color, type: 'dashed', width: 2 }, data: [{ yAxis: 1 }],
        },
      },
    ],
  };
  return <EChart option={option} height={height} label={label} morph={morph} />;
}
