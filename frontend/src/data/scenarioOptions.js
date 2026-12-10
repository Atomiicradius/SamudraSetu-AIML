// Scenario option lists, copied from the original dashboard (ScenarioPanel.jsx and
// App.jsx) so the planner does not pull the legacy code or stylesheet into its chunk.
export const ORIGINS = ['Australia', 'United States', 'Mozambique', 'Russia', 'Indonesia'];
export const DESTINATIONS = ['Paradip', 'Visakhapatnam', 'Gangavaram', 'Gopalpur', 'Dhamra', 'Sagar/Sandheads', 'Haldia'];
export const VESSEL_CLASSES = ['Capesize', 'Panamax', 'Supramax', 'Handysize'];
export const VESSEL_MAX_DWT = { Handysize: 40000, Supramax: 60000, Panamax: 80000, Capesize: 180000 };
export const HORIZON_STEPS = [7, 14, 30, 60];
export const CONGESTION_LEVELS = [['Low', 'Low congestion'], ['Medium', 'Medium congestion'], ['High', 'High congestion']];
export const AVAILABILITY_LEVELS = [['Low', 'Tight supply (low availability)'], ['Medium', 'Balanced supply (medium)'], ['High', 'Ample tonnage (high availability)']];

export const DEFAULT_SCENARIO = {
  origin: 'Australia',
  destination: 'Paradip',
  vessel_class: 'Capesize',
  cargo_quantity_mt: 150000,
  horizon_steps: 7,
  congestion_level: 'Medium',
  availability_level: 'Medium',
  // Placeholder only: enter your current quote.
  reference_rate_usd_per_mt: 20,
};

// [lat, lng] of the origin hubs and Indian ports. Checked against the Natural Earth coastline
// (src/data/ports.test.js): every point lies within a few km of the real coast.
export const COORDS = {
  Australia: [-32.9283, 151.7817],
  'United States': [36.8468, -76.2951],
  Mozambique: [-25.9692, 32.5732],
  Indonesia: [-1.2379, 116.8529],
  Russia: [43.1155, 131.8855],
  Paradip: [20.2631, 86.67],
  Visakhapatnam: [17.69, 83.29], // the harbour, not the city centre
  Gangavaram: [17.621, 83.232],
  Gopalpur: [19.2613, 84.9075],
  Dhamra: [20.77, 86.95],
  'Sagar/Sandheads': [21.64, 88.08], // Sagar Island, at the mouth of the Hooghly
  Haldia: [22.03, 88.1],
};

// Which index forecasts each vessel class. A class whose own index is missing from
// the forecast file falls back to BDI and is badged as a proxy in the UI.
export const INDEX_BY_CLASS = { Capesize: 'bci', Panamax: 'bpi', Supramax: 'bsi', Handysize: 'bhsi' };
export const PROXY_INDEX = 'bdi';

// Scenario assumptions: multipliers on the reference cost, set by the user's
// judgement, not estimated from data. They are shown as separate lines and are
// never blended into a model forecast.
export const SCENARIO_ADJUSTMENTS = {
  congestion: { Low: 1.0, Medium: 1.01, High: 1.03 },
  availability: { Low: 1.03, Medium: 1.0, High: 0.98 },
};
