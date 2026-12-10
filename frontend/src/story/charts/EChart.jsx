import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { CustomChart, LineChart } from 'echarts/charts';
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

import { AXIS, GRID_LINE, themed } from './theme.js';

echarts.use([CustomChart, LineChart, DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, CanvasRenderer]);

export { AXIS, GRID_LINE };

const MORPH = ['series', 'legend', 'xAxis', 'yAxis', 'grid'];

// One thin wrapper for every chart outside the story page: shared theme, a
// resize observer, and two update modes. By default each new option replaces
// the old one; with `morph` series keep their ids and animate to the new data.
// onEvents: { eventName: handler }, registered once, always calling the latest handler.
export default function EChart({ option, height = 340, label, morph = false, onEvents }) {
  const host = useRef(null);
  const chart = useRef(null);
  const handlers = useRef(onEvents);
  handlers.current = onEvents;
  const first = useRef(true);

  useEffect(() => {
    const c = echarts.init(host.current, null, { renderer: 'canvas' });
    chart.current = c;
    Object.keys(handlers.current ?? {}).forEach((name) => c.on(name, (e) => handlers.current?.[name]?.(e)));
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(host.current);
    return () => { ro.disconnect(); c.dispose(); chart.current = null; first.current = true; };
  }, []);

  useEffect(() => {
    const c = chart.current;
    if (!c) return;
    const next = themed(option);
    if (morph && !first.current) c.setOption(next, { replaceMerge: MORPH });
    else c.setOption(next, { notMerge: true });
    first.current = false;
  }, [option, morph]);

  return <div ref={host} role="img" aria-label={label} style={{ height, width: '100%' }} />;
}
