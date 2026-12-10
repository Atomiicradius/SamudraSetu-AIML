import { HORIZONS } from '../../data/loadResults.js';
import EChart, { AXIS, GRID_LINE } from './EChart.jsx';

// TimesFM P10-P90 coverage, raw and calibrated, for one or more datasets.
export default function CoverageChart({ datasets, height = 320, label }) {
  const series = [];
  const color = '#C6F432';
  datasets.forEach((d, idx) => {
    const raw = HORIZONS.map((h) => d.horizons[h]?.models?.timesfm?.coverage ?? null);
    const cal = HORIZONS.map((h) => d.horizons[h]?.models?.timesfm?.coverageCalibrated ?? null);
    series.push({
      name: `${d.shortLabel} raw`, type: 'bar', data: raw, itemStyle: { color, opacity: idx ? 0.55 : 0.9, borderRadius: [3, 3, 0, 0] },
    });
    series.push({
      name: `${d.shortLabel} calibrated`, type: 'bar', data: cal,
      itemStyle: { color: 'transparent', borderColor: color, borderWidth: 2, borderType: idx ? 'dashed' : 'solid', borderRadius: [3, 3, 0, 0] },
    });
  });
  const option = {
    animationDuration: 1200,
    grid: { left: 48, right: 20, top: 40, bottom: 40 },
    legend: { top: 0, textStyle: { color: AXIS }, icon: 'roundRect', data: series.map((s) => s.name) },
    tooltip: { trigger: 'axis', backgroundColor: '#0E1626', borderColor: GRID_LINE, textStyle: { color: '#E6EDF7' }, valueFormatter: (v) => (v == null ? '-' : `${v.toFixed(1)}%`) },
    xAxis: { type: 'category', data: HORIZONS.map((h) => `${h} steps`), axisLabel: { color: AXIS }, axisLine: { lineStyle: { color: GRID_LINE } } },
    yAxis: { type: 'value', min: 50, max: 100, axisLabel: { color: AXIS, formatter: '{value}%' }, splitLine: { lineStyle: { color: GRID_LINE } } },
    series: [
      ...series,
      {
        name: 'Target 80%', type: 'line', data: [], silent: true,
        markLine: { silent: true, symbol: 'none', animation: false, label: { formatter: 'target 80%', color: '#E6EDF7', position: 'insideEndTop' }, lineStyle: { color: '#E6EDF7', type: 'dashed', width: 2 }, data: [{ yAxis: 80 }] },
      },
    ],
  };
  return <EChart option={option} height={height} label={label} />;
}
