import { lazy, Suspense } from 'react';

const RatioChart = lazy(() => import('./charts/RatioChart.jsx'));
const CoverageChart = lazy(() => import('./charts/CoverageChart.jsx'));

function Placeholder({ height }) {
  return <div className="st-chart-placeholder" style={{ height }} aria-hidden="true" />;
}

// Renders a chart lazily (its own chunk).
export function LazyRatioChart({ height = 340, ...props }) {
  return (
    <Suspense fallback={<Placeholder height={height} />}>
      <RatioChart height={height} {...props} />
    </Suspense>
  );
}

export function LazyCoverageChart({ height = 320, ...props }) {
  return (
    <Suspense fallback={<Placeholder height={height} />}>
      <CoverageChart height={height} {...props} />
    </Suspense>
  );
}
