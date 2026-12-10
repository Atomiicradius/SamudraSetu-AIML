import { lazy, Suspense } from 'react';
import { useChapter } from './Chapter.jsx';

const RatioChart = lazy(() => import('./charts/RatioChart.jsx'));
const CoverageChart = lazy(() => import('./charts/CoverageChart.jsx'));

function Placeholder({ height }) {
  return <div className="st-chart-placeholder" style={{ height }} aria-hidden="true" />;
}

// Renders a chart lazily, and inside a chapter only once the chapter has been
// entered, so the chart's own entry animation draws it as you arrive.
export function LazyRatioChart({ height = 340, ...props }) {
  const { entered } = useChapter();
  return (
    <Suspense fallback={<Placeholder height={height} />}>
      {entered ? <RatioChart height={height} {...props} /> : <Placeholder height={height} />}
    </Suspense>
  );
}

export function LazyCoverageChart({ height = 320, ...props }) {
  const { entered } = useChapter();
  return (
    <Suspense fallback={<Placeholder height={height} />}>
      {entered ? <CoverageChart height={height} {...props} /> : <Placeholder height={height} />}
    </Suspense>
  );
}
