import EChart, { AXIS, GRID_LINE } from './EChart.jsx';

// History line, TimesFM median with a shaded P10 to P90 band, LSTM points.
export default function ConeChart({ snapshot, height = 380 }) {
  const hist = snapshot.history;
  const tf = snapshot.timesfm;
  const lstm = snapshot.lstm;
  const dates = [...hist.map((p) => p.date), ...tf.dates];
  const pad = (arr, before) => [...Array(before).fill(null), ...arr];
  const nh = hist.length;
  const lastHist = hist[nh - 1].value;
  const lstmByDate = new Map(lstm.dates.map((d, i) => [d, lstm.values[i]]));
  const option = {
    animationDuration: 1500,
    grid: { left: 60, right: 24, top: 40, bottom: 56 },
    legend: { top: 0, textStyle: { color: AXIS }, icon: 'roundRect', data: ['History', 'TimesFM median', 'TimesFM P10 to P90', 'LSTM'] },
    tooltip: { trigger: 'axis', backgroundColor: '#0E1626', borderColor: GRID_LINE, textStyle: { color: '#E6EDF7' }, valueFormatter: (v) => (v == null ? '-' : `${Math.round(v)} ${snapshot.unit}`) },
    xAxis: { type: 'category', data: dates, boundaryGap: false, axisLabel: { color: AXIS, hideOverlap: true }, axisLine: { lineStyle: { color: GRID_LINE } } },
    yAxis: { type: 'value', scale: true, name: snapshot.unit, nameTextStyle: { color: AXIS }, axisLabel: { color: AXIS }, splitLine: { lineStyle: { color: GRID_LINE } } },
    series: [
      { name: 'History', type: 'line', showSymbol: false, data: [...hist.map((p) => p.value), ...Array(tf.dates.length).fill(null)], lineStyle: { color: '#E6EDF7', width: 2 } },
      { name: 'p10 base', type: 'line', stack: 'band', showSymbol: false, silent: true, tooltip: { show: false }, lineStyle: { opacity: 0 }, data: pad(tf.p10, nh), legendHoverLink: false },
      { name: 'TimesFM P10 to P90', type: 'line', stack: 'band', showSymbol: false, silent: true, lineStyle: { opacity: 0 }, areaStyle: { color: '#C6F432', opacity: 0.16 }, data: pad(tf.p90.map((v, i) => v - tf.p10[i]), nh) },
      { name: 'TimesFM median', type: 'line', showSymbol: false, data: [...Array(nh - 1).fill(null), lastHist, ...tf.median], lineStyle: { color: '#C6F432', width: 3 }, itemStyle: { color: '#C6F432' } },
      {
        name: 'LSTM', type: 'line', symbolSize: 10, lineStyle: { color: '#7DD3FC', width: 2, type: 'solid' }, itemStyle: { color: '#7DD3FC' }, connectNulls: true,
        data: [...Array(nh - 1).fill(null), lastHist, ...tf.dates.map((d) => (lstmByDate.has(d) ? lstmByDate.get(d) : null))],
        showSymbol: true, symbol: (value) => (value == null ? 'none' : 'circle'),
      },
    ],
  };
  return <EChart option={option} height={height} label="BDI history with a 60-step TimesFM forecast band and LSTM forecast points" />;
}
