import { useMemo } from 'react';
import { explorerModels, explorerOption } from './explorerOption.js';
import EChart from './EChart.jsx';

// Lollipops of each model's error as a multiple of persistence, with 95%
// interval whiskers. Moves smoothly when the dataset or horizon changes.
export default function ExplorerChart({ dataset, horizon, hoverId, onHover, height = 340, label }) {
  const option = useMemo(() => explorerOption(dataset, horizon, hoverId), [dataset, horizon, hoverId]);
  const models = explorerModels(dataset, horizon);
  return (
    <EChart option={option} height={height} label={label} morph
      onEvents={{
        mouseover: (e) => { if (e.seriesId === 'models') onHover?.(models[e.dataIndex]?.id ?? null); },
        globalout: () => onHover?.(null),
      }} />
  );
}
