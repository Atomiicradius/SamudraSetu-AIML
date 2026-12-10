import { lazy, Suspense } from 'react';

const RatioChart = lazy(() => import('./charts/RatioChart.jsx'));

function Placeholder({ height }) {
  return <div className="st-chart-placeholder" style={{ height }} aria-hidden="true" />;
}

// Renders the ratio chart lazily (its own chunk).
export function LazyRatioChart({ height = 340, ...props }) {
  return (
    <Suspense fallback={<Placeholder height={height} />}>
      <RatioChart height={height} {...props} />
    </Suspense>
  );
}
