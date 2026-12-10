// Fetches public/planner_forecasts.json (written by backend/training/make_planner_forecasts.py).
let cache = null;
export function loadPlanner(baseUrl = import.meta.env?.BASE_URL ?? '/') {
  if (!cache) {
    cache = fetch(`${baseUrl}planner_forecasts.json`)
      .then((r) => { if (!r.ok) throw new Error(`planner_forecasts.json: HTTP ${r.status}`); return r.json(); })
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
}
