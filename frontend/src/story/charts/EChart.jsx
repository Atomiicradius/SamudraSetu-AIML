import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts/core';
import { CustomChart, LineChart, BarChart } from 'echarts/charts';
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([CustomChart, LineChart, BarChart, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, CanvasRenderer]);

export const AXIS = '#8A97AD';
export const GRID_LINE = 'rgba(255,255,255,0.08)';

// Thin wrapper so every chart shares the dark theme and loads as one lazy chunk.
export default function EChart({ option, height = 340, label }) {
  return (
    <div role="img" aria-label={label}>
      <ReactEChartsCore
        echarts={echarts}
        option={{ backgroundColor: 'transparent', textStyle: { fontFamily: 'Inter, system-ui, sans-serif', color: AXIS }, ...option }}
        style={{ height, width: '100%' }}
        notMerge
        lazyUpdate
      />
    </div>
  );
}
