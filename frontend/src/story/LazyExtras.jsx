import { lazy, Suspense } from 'react';

export const ExplorerChart = lazy(() => import('./charts/ExplorerChart.jsx'));
export const ConeChart = lazy(() => import('./charts/ConeChart.jsx'));

export function ChartFallback({ height = 300 }) {
  return <div className="st-chart-placeholder" style={{ height }} aria-hidden="true" />;
}

export function WithFallback({ height, children }) {
  return <Suspense fallback={<ChartFallback height={height} />}>{children}</Suspense>;
}
