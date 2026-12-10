import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as echarts from 'echarts/core';
import { CustomChart, LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, MarkLineComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

import { HORIZONS } from '../../data/loadResults.js';
import { buildStoryOption } from './buildStoryOption.js';

echarts.use([CustomChart, LineChart, GridComponent, LegendComponent, MarkLineComponent, TitleComponent, TooltipComponent, CanvasRenderer]);

const REPLACE = ['series', 'grid', 'xAxis', 'yAxis', 'legend', 'title'];

// The one persistent chart. The page pushes { chapter, p, horizon } into it and
// it morphs between chapters with setOption (stable series ids). While
// scrubbing within a chapter it updates without animation so it follows the
// scroll exactly. Under reduced motion it never animates and shows final values.
const StoryChart = forwardRef(function StoryChart({ results, reduced, onHoverHorizon, label, initial }, ref) {
  const host = useRef(null);
  const chart = useRef(null);
  const state = useRef({ chapter: 0, p: 0, horizon: 7, hover: null, selected: {}, phase: null });
  const hoverCb = useRef(onHoverHorizon);
  hoverCb.current = onHoverHorizon;

  const apply = (force = false) => {
    const c = chart.current;
    if (!c) return;
    const s = state.current;
    const p = reduced ? 1 : s.p;
    const built = buildStoryOption({ chapter: s.chapter, p, results, hover: s.hover, narrow: (host.current?.clientWidth ?? 999) < 520, horizonIdx: HORIZONS.indexOf(s.horizon), selected: s.selected });
    const animate = !reduced && (force || built.phase !== s.phase);
    s.phase = built.phase;
    c.setOption(
      { ...built.option, animation: animate, animationDuration: 700, animationDurationUpdate: animate ? 800 : 0, animationEasing: 'cubicOut' },
      { replaceMerge: REPLACE },
    );
  };

  useImperativeHandle(ref, () => ({
    update(next, force = false) {
      Object.assign(state.current, next);
      apply(force);
    },
  }));

  useEffect(() => {
    const c = echarts.init(host.current, null, { renderer: 'canvas' });
    if (initial) Object.assign(state.current, initial);
    chart.current = c;
    c.on('mouseover', (e) => {
      if (e.seriesType === 'custom') {
        const id = e.seriesId;
        if (id === 'heat') return;
        const key = String(id).replace('@bci', '');
        if (state.current.hover !== key) { state.current.hover = key; apply(false); }
        if (e.seriesType === 'custom' && e.dataIndex != null) hoverCb.current?.(HORIZONS[e.dataIndex]);
      }
    });
    c.on('globalout', () => {
      if (state.current.hover) { state.current.hover = null; apply(false); }
    });
    c.on('legendselectchanged', (e) => { state.current.selected = e.selected; });
    const ro = new ResizeObserver(() => { c.resize(); apply(false); });
    ro.observe(host.current);
    apply(true);
    return () => { ro.disconnect(); c.dispose(); chart.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, reduced]);

  return <div ref={host} className="sb-canvas" role="img" aria-label={label} />;
});

export default StoryChart;
