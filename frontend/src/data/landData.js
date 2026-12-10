import { feature } from 'topojson-client';

// Natural Earth land outline (public/globe/land-*.json, TopoJSON). Fetched once per resolution.
const cache = {};
export function loadLand(res = '50m', baseUrl = import.meta.env?.BASE_URL ?? '/') {
  if (!cache[res]) {
    cache[res] = fetch(`${baseUrl}globe/land-${res}.json`)
      .then((r) => { if (!r.ok) throw new Error(`land-${res}.json: HTTP ${r.status}`); return r.json(); })
      .then((topo) => feature(topo, topo.objects.land))
      .catch((e) => { delete cache[res]; throw e; });
  }
  return cache[res];
}
