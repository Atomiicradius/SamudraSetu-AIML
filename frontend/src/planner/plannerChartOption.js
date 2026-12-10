import { AXIS, GRID_LINE, INK, LIME, tooltipStyle } from '../story/charts/theme.js';

// History (last 60 values) plus the forecast to horizon h. Only TimesFM has a
// full path; the other models are drawn as a straight line from the last value
// to their point forecast, because only the point values are stored.
export function buildPlannerOption({ index, h, forecasts, hidden = [] }) {
  const hist = index.history;
  const dates = [...hist.map((p) => p.date), ...index.future_dates.slice(0, h)];
  const nHist = hist.length;
  const pad = (arr) => [...Array(nHist - 1).fill(null), index.last, ...arr];
  const hasAll = (key) => !hidden.includes(key);
  const series = [
    { id: 'history', name: 'History', type: 'line', showSymbol: false, data: [...hist.map((p) => p.value), ...Array(h).fill(null)], lineStyle: { color: INK, width: 2 }, itemStyle: { color: INK }, z: 5 },
  ];
  const tf = index.timesfm_path;
  if (hasAll('timesfm') && tf) {
    const lo = tf.p10.slice(0, h);
    const span = tf.p90.slice(0, h).map((v, i) => v - lo[i]);
    series.push(
      { id: 'band-base', name: 'band-base', type: 'line', stack: 'band', silent: true, showSymbol: false, data: pad(lo), lineStyle: { opacity: 0 }, tooltip: { show: false } },
      { id: 'band', name: 'TimesFM P10\u2013P90', type: 'line', stack: 'band', silent: true, showSymbol: false, data: [...Array(nHist - 1).fill(null), 0, ...span], lineStyle: { opacity: 0 }, areaStyle: { color: 'rgba(198,244,50,0.14)' } },
    );
  }
  forecasts.forEach((f) => {
    if (!hasAll(f.key)) return;
    const data = f.key === 'timesfm' && tf
      ? pad(tf.median.slice(0, h))
      : [...Array(nHist - 1).fill(null), index.last, ...Array(h - 1).fill(null), f.value];
    series.push({
      id: f.key, name: f.label, type: 'line', showSymbol: f.key !== 'timesfm', symbolSize: 7, connectNulls: true, data,
      lineStyle: { color: f.color, width: f.key === 'timesfm' ? 2.5 : 2, type: f.key === 'persistence' ? 'dashed' : 'solid' },
      itemStyle: { color: f.color },
    });
  });
  return {
    animationDuration: 900,
    grid: { left: 54, right: 16, top: 16, bottom: 36 },
    tooltip: { trigger: 'axis', ...tooltipStyle, formatter: (ps) => {
      const rows = ps.filter((p) => p.value != null && p.seriesId !== 'band-base' && p.seriesId !== 'band')
        .map((p) => `${p.marker}${p.seriesName}: <b>${Math.round(p.value).toLocaleString('en-US')}</b>`);
      return [ps[0]?.axisValueLabel, ...rows].join('<br/>');
    } },
    xAxis: { type: 'category', data: dates, boundaryGap: false, axisLine: { lineStyle: { color: GRID_LINE } }, axisLabel: { color: AXIS, hideOverlap: true }, axisTick: { show: false },
      },
    yAxis: { type: 'value', scale: true, axisLabel: { color: AXIS, formatter: (v) => v.toLocaleString('en-US') }, splitLine: { lineStyle: { color: GRID_LINE } } },
    series,
    // marks where the history ends and the forecast begins
    ...(h ? { } : {}),
    color: [LIME],
  };
}
