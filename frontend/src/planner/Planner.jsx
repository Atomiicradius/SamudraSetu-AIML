import { useEffect, useMemo, useState } from 'react';
import { loadPlanner } from '../data/loadPlanner.js';
import { DEFAULT_SCENARIO } from '../data/scenarioOptions.js';
import DataGate from '../story/DataGate.jsx';
import HoloCard, { HoloGrid } from '../story/HoloCard.jsx';
import EChart from '../story/charts/EChart.jsx';
import CostImpact from './CostImpact.jsx';
import ModelCards from './ModelCards.jsx';
import PlannerForm from './PlannerForm.jsx';
import { buildPlannerOption } from './plannerChartOption.js';
import { costRows, edgeStatus, indexFor, modelForecasts, plainRead, scenarioLines, testedRow } from './plannerMath.js';
import { money } from './CostImpact.jsx';

export const PROXY_BADGE = 'BDI proxy, no class-specific index in this build';

export function usePlannerData() {
  const [state, setState] = useState({ snapshot: null, error: null });
  useEffect(() => {
    let on = true;
    loadPlanner().then((snapshot) => on && setState({ snapshot, error: null })).catch((error) => on && setState({ snapshot: null, error }));
    return () => { on = false; };
  }, []);
  return state;
}

export function PlannerView({ snapshot, results, initial = DEFAULT_SCENARIO }) {
  const [sc, setSc] = useState(initial);
  const [hidden, setHidden] = useState([]);
  const h = sc.horizon_steps;
  const { code, proxy, index } = indexFor(sc.vessel_class, snapshot);
  const forecasts = useMemo(() => modelForecasts(index, h), [index, h]);
  const option = useMemo(() => buildPlannerOption({ index, h, forecasts, hidden }), [index, h, forecasts, hidden]);
  const rows = costRows(forecasts, sc.cargo_quantity_mt, sc.reference_rate_usd_per_mt);
  const lead = forecasts.find((f) => f.key === 'timesfm') ?? forecasts[0];
  const read = plainRead(lead, testedRow(results, code, lead.key, h));
  const adj = scenarioLines(sc, sc.cargo_quantity_mt, sc.reference_rate_usd_per_mt);
  const toggle = (k) => setHidden((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]));

  return (
    <section className="st-section pl-root" aria-labelledby="pl-h">
      <p className="st-kicker">Planner</p>
      <h1 id="pl-h" className="st-h2">Index forecasts for your vessel class</h1>
      <p className="st-body">Pick a scenario. The charts and cards show what each model expects the vessel-class index to do, and what that move would mean on your reference rate.</p>
      <div className="pl-layout">
        <PlannerForm value={sc} onChange={setSc} />
        <div className="pl-out">
          <div className="pl-source">
            <span className="pl-index" data-testid="index-code">{code.toUpperCase()}</span>
            <span>{index.label}, last value {Math.round(index.last).toLocaleString('en-US')} {index.unit} as of {index.as_of}</span>
            {proxy && <span className="pl-badge" data-testid="proxy-badge">{PROXY_BADGE}</span>}
          </div>
          <div className="pl-chart">
            <EChart option={option} height={320} morph label={`${index.label}: last 60 values and the ${h}-step forecast`} />
            <div className="st-chips" role="group" aria-label="Models shown">
              {forecasts.map((f) => (
                <button key={f.key} type="button" className={`st-chip${hidden.includes(f.key) ? '' : ' is-on'}`} aria-pressed={!hidden.includes(f.key)} onClick={() => toggle(f.key)}>{f.label}</button>
              ))}
            </div>
            <p className="pl-note">{index.history_note}</p>
          </div>
          <ModelCards forecasts={forecasts} results={results} code={code} h={h} unit={index.unit} />
          <CostImpact rows={rows} cargoMt={sc.cargo_quantity_mt} rate={sc.reference_rate_usd_per_mt} />
          <HoloCard variant="info" title="What this suggests" className="pl-read">
            <span data-testid="plain-read">{read.text}</span>
          </HoloCard>
          <HoloCard variant="note" title="Scenario adjustments (your assumption)" className="pl-adj">
            Set by you, kept apart from the model forecast and never blended into it.
            <ul className="pl-adj-list">
              {adj.map((a) => (
                <li key={a.key}>{a.label}: multiplier {a.multiplier.toFixed(2)}×, about {a.amount >= 0 ? '+' : ''}{money(a.amount)} on the reference cost</li>
              ))}
            </ul>
          </HoloCard>
          <HoloCard variant="warning" title="What is not forecast" className="pl-foot">
            Route-level freight rates and port congestion are not forecast by the models here. The forecast is for the vessel-class index ({index.label}), and the cost view only scales your own reference rate by its expected move.
          </HoloCard>
        </div>
      </div>
    </section>
  );
}

export default function Planner() {
  const { snapshot, error } = usePlannerData();
  return (
    <DataGate>
      {({ results }) => {
        if (error) return <section className="st-section" role="alert"><h2>Planner data could not be loaded</h2><p className="st-body">{error.message}</p></section>;
        if (!snapshot) return <section className="st-section"><p className="st-body" role="status">Loading forecasts…</p></section>;
        return <PlannerView snapshot={snapshot} results={results} />;
      }}
    </DataGate>
  );
}
