import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { feature } from 'topojson-client';

import { COORDS } from './scenarioOptions.js';
import { PORTS } from '../story/HeroGlobe.jsx';

// Every port drawn on the globe or the planner map must sit on the real coast
// (Natural Earth 1:50m land outline, public/globe/land-50m.json).
const topo = JSON.parse(readFileSync(join(process.cwd(), 'public', 'globe', 'land-50m.json'), 'utf8'));
const land = feature(topo, topo.objects.land);
const rings = [];
for (const f of land.features ?? [land]) {
  const g = f.geometry;
  for (const poly of (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)) for (const ring of poly) rings.push(ring);
}
const rad = (d) => (d * Math.PI) / 180;
const km = ([la1, lo1], [la2, lo2]) => {
  const a = Math.sin(rad(la2 - la1) / 2) ** 2 + Math.cos(rad(la1)) * Math.cos(rad(la2)) * Math.sin(rad(lo2 - lo1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};
// distance to the nearest coastline segment (not vertex: the 50m outline has long segments)
function segKm(pt, [ax, ay], [bx, by]) {
  const k = Math.cos(rad(pt[0]));
  const dx = (bx - ax) * k; const dy = by - ay;
  const t = Math.max(0, Math.min(1, (((pt[1] - ax) * k) * dx + (pt[0] - ay) * dy) / (dx * dx + dy * dy || 1)));
  return km(pt, [ay + t * dy, ax + (t * (bx - ax))]);
}
function coastKm(pt) {
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i += 1) {
      if (Math.abs(ring[i][1] - pt[0]) > 1 && Math.abs(ring[i - 1][1] - pt[0]) > 1) continue;
      best = Math.min(best, segKm(pt, ring[i - 1], ring[i]));
    }
  }
  return best;
}

// The 50m outline is generalised in bays and estuaries (a 1:10m check puts every port within 4 km).
const MAX_KM = 10;
describe('port coordinates sit on the real coastline', () => {
  const hero = Object.values(PORTS).map((p) => [p.name, [p.lat, p.lng]]);
  const planner = Object.entries(COORDS).map(([n, c]) => [`planner: ${n}`, c]);
  it.each([...hero, ...planner])('%s is within %i km of the coast'.replace('%i', MAX_KM), (_name, pt) => {
    expect(coastKm(pt)).toBeLessThan(MAX_KM);
  });
});
