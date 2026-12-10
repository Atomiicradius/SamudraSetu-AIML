import { useMemo } from 'react';
import EChart from './EChart.jsx';
import { AXIS, GRID_LINE, INK, LIME, axisLine, splitLine, tooltipStyle } from './theme.js';

const STAGE = { history: 0, band: 1300, median: 2300, lstm: 3100 }; // ms: draw order

// History draws first, then the P10 to P90 band fans out from the last point,
// then the TimesFM median and the four LSTM points appear. Crosshair, zoom
// slider and clickable legend are built in.
export default function ConeChart({ snapshot, height = 400 }) {
  const option = useMemo(() => {
    const hist = snapshot.history;
    const tf = snapshot.timesfm;
    const lstm = snapshot.lstm;
    const nh = hist.length;
    const dates = [...hist.map((p) => p.date), ...tf.dates];
    const pad = (arr, before) => [...Array(before).fill(null), ...arr];
    const lastHist = hist[nh - 1].value;
    const lstmByDate = new Map(lstm.dates.map((d, i) => [d, lstm.values[i]]));
    const unit = snapshot.unit;
    const fmt = (v) => (v == null ? null : `${Math.round(v).toLocaleString('en-US')} ${unit}`);
    return {
      animationDuration: 1200, animationEasing: 'cubicOut',
      grid: { left: 64, right: 24, top: 44, bottom: 78 },
      legend: { top: 0, textStyle: { color: AXIS }, icon: 'roundRect', data: ['History', 'TimesFM median', 'TimesFM P10 to P90', 'LSTM'] },
      tooltip: {
        ...tooltipStyle, trigger: 'axis', axisPointer: { type: 'cross', lineStyle: { color: LIME, opacity: 0.5 }, crossStyle: { color: LIME, opacity: 0.4 }, label: { backgroundColor: '#0E1626', borderColor: LIME, borderWidth: 1, color: INK } },
        formatter: (params) => {
          const i = params[0].dataIndex;
          const lines = [`<b>${dates[i]}</b>`];
          if (i < nh) lines.push(`History ${fmt(hist[i].value)}`);
          else {
            const k = i - nh;
            lines.push(`TimesFM median ${fmt(tf.median[k])}`, `P10 ${fmt(tf.p10[k])}`, `P90 ${fmt(tf.p90[k])}`);
            if (lstmByDate.has(dates[i])) lines.push(`LSTM ${fmt(lstmByDate.get(dates[i]))}`);
          }
          return lines.join('<br/>');
        },
      },
      dataZoom: [
        { type: 'inside', xAxisIndex: 0, filterMode: 'none' },
        { type: 'slider', xAxisIndex: 0, height: 22, bottom: 8, filterMode: 'none', borderColor: GRID_LINE, backgroundColor: 'rgba(255,255,255,0.03)', fillerColor: 'rgba(198,244,50,0.12)', handleStyle: { color: LIME, borderColor: LIME }, moveHandleStyle: { color: LIME }, textStyle: { color: AXIS }, dataBackground: { lineStyle: { color: GRID_LINE }, areaStyle: { color: 'rgba(255,255,255,0.04)' } } },
      ],
      xAxis: { type: 'category', data: dates, boundaryGap: false, axisLabel: { color: AXIS, hideOverlap: true }, axisLine },
      yAxis: { type: 'value', scale: true, name: unit, nameTextStyle: { color: AXIS, align: 'left' }, axisLabel: { color: AXIS, formatter: (v) => v.toLocaleString('en-US') }, splitLine },
      series: [
        { id: 'history', name: 'History', type: 'line', showSymbol: false, data: [...hist.map((p) => p.value), ...Array(tf.dates.length).fill(null)], lineStyle: { color: INK, width: 2 }, itemStyle: { color: INK }, animationDuration: 1300, animationDelay: STAGE.history },
        { id: 'p10', name: 'p10 base', type: 'line', stack: 'band', showSymbol: false, silent: true, tooltip: { show: false }, lineStyle: { opacity: 0 }, data: pad(tf.p10, nh), animationDelay: STAGE.band },
        { id: 'band', name: 'TimesFM P10 to P90', type: 'line', stack: 'band', showSymbol: false, silent: true, lineStyle: { opacity: 0 }, itemStyle: { color: LIME }, areaStyle: { color: LIME, opacity: 0.16 }, data: pad(tf.p90.map((v, i) => v - tf.p10[i]), nh), animationDuration: 1000, animationDelay: STAGE.band },
        { id: 'median', name: 'TimesFM median', type: 'line', showSymbol: false, data: [...Array(nh - 1).fill(null), lastHist, ...tf.median], lineStyle: { color: LIME, width: 3 }, itemStyle: { color: LIME }, animationDuration: 900, animationDelay: STAGE.median },
        {
          id: 'lstm', name: 'LSTM', type: 'line', showSymbol: true, showAllSymbol: true, symbolSize: 12, connectNulls: true, lineStyle: { color: '#7DD3FC', width: 1.5, type: 'dashed' }, itemStyle: { color: '#7DD3FC', borderColor: '#070B14', borderWidth: 2 },
          symbol: (value) => (value == null ? 'none' : 'circle'),
          data: [...Array(nh - 1).fill(null), lastHist, ...tf.dates.map((d) => (lstmByDate.has(d) ? lstmByDate.get(d) : null))],
          animationDuration: 700, animationDelay: (idx) => STAGE.lstm + (idx - nh) * 12,
        },
      ],
    };
  }, [snapshot]);
  return <EChart option={option} height={height} label="BDI history with a 60-step TimesFM forecast band and LSTM forecast points" />;
}
