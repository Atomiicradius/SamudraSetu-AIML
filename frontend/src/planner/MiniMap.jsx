import { useEffect, useState } from 'react';
import { COORDS } from '../data/scenarioOptions.js';
import { loadLand } from '../data/landData.js';

// Equirectangular map: Natural Earth land outline, two port points and a curved arc between them.
const W = 300; const H = 130;
const project = ([lat, lng]) => [((lng + 180) / 360) * W, ((90 - lat) / 180) * H];

export function landPath(land) {
  let d = '';
  for (const f of land.features ?? [land]) {
    const g = f.geometry;
    for (const poly of (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)) {
      for (const ring of poly) {
        d += ring.map(([lng, lat], i) => `${i ? 'L' : 'M'}${project([lat, lng]).map((v) => v.toFixed(1)).join(',')}`).join('') + 'Z';
      }
    }
  }
  return d;
}

export default function MiniMap({ origin, destination }) {
  const [land, setLand] = useState('');
  useEffect(() => { let on = true; loadLand('110m').then((f) => on && setLand(landPath(f))).catch(() => {}); return () => { on = false; }; }, []);
  const [x1, y1] = project(COORDS[origin]);
  const [x2, y2] = project(COORDS[destination]);
  const cx = (x1 + x2) / 2; const cy = Math.min(y1, y2) - 28;
  return (
    <svg className="pl-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Route from ${origin} to ${destination}`}>
      {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} className="pl-map-grid" />)}
      {[0.25, 0.5, 0.75].map((f) => <line key={`v${f}`} y1="0" y2={H} x1={W * f} x2={W * f} className="pl-map-grid" />)}
      {land && <path d={land} className="pl-map-land" />}
      <path d={`M${x1},${y1} Q${cx},${cy} ${x2},${y2}`} className="pl-map-arc" />
      <path key={`${origin}-${destination}`} d={`M${x1},${y1} Q${cx},${cy} ${x2},${y2}`} pathLength="1" className="pl-map-draw" />
      <circle key={`o${origin}`} cx={x1} cy={y1} r="3" className="pl-map-dot pl-pop" /><circle key={`d${destination}`} cx={x2} cy={y2} r="3" className="pl-map-dot is-dest pl-pop" />
      <text x={Math.min(Math.max(x1, 36), W - 36)} y={Math.min(y1 + 15, H - 3)} textAnchor="middle" className="pl-map-label">{origin}</text>
      <text x={Math.min(Math.max(x2, 36), W - 36)} y={Math.max(y2 - 8, 10)} textAnchor="middle" className="pl-map-label">{destination}</text>
    </svg>
  );
}
