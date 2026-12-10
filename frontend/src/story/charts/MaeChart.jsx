import { FAMILIES } from '../../data/loadResults.js';
import EChart, { AXIS, GRID_LINE } from './EChart.jsx';

// Bars of MAE per model with the persistence level as a dashed line.
export default function MaeChart({ rows, unit, digits, height = 300, label }) {
  const base = rows.find((r) => r.id === 'persistence')?.mae;
  const option = {
    animationDuration: 900,
    grid: { left: 56, right: 96, top: 20, bottom: 56 },
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0E1626', borderColor: GRID_LINE, textStyle: { color: '#E6EDF7' },
      valueFormatter: (v) => `${Number(v).toFixed(digits)} ${unit}`,
    },
    xAxis: { type: 'category', data: rows.map((r) => r.label), axisLabel: { color: AXIS, interval: 0, hideOverlap: false }, axisLine: { lineStyle: { color: GRID_LINE } } },
    yAxis: { type: 'value', name: `MAE (${unit})`, nameTextStyle: { color: AXIS }, axisLabel: { color: AXIS }, splitLine: { lineStyle: { color: GRID_LINE } } },
    series: [{
      type: 'bar', data: rows.map((r) => ({ value: r.mae, itemStyle: { color: r.color ?? FAMILIES[r.family].color, borderRadius: [4, 4, 0, 0] } })),
      barMaxWidth: 64, name: 'MAE',
      markLine: base == null ? undefined : {
        silent: true, symbol: 'none', animation: false,
        label: { formatter: 'persistence', color: '#E6EDF7', position: 'end', align: 'left' },
        lineStyle: { color: FAMILIES.persistence.color, type: 'dashed', width: 2 }, data: [{ yAxis: base }],
      },
    }],
  };
  return <EChart option={option} height={height} label={label} />;
}
