import HoloCard from '../story/HoloCard.jsx';
import InfoTip from '../story/InfoTip.jsx';
import {
  AVAILABILITY_LEVELS, CONGESTION_LEVELS, DESTINATIONS, HORIZON_STEPS, ORIGINS, VESSEL_CLASSES, VESSEL_MAX_DWT,
} from '../data/scenarioOptions.js';
import MiniMap from './MiniMap.jsx';

const fmt = (n) => n.toLocaleString('en-US');
const TAGS = { forecast: 'Changes forecast', cost: 'Changes cost', scenario: 'Changes scenario cost', voyage: 'Changes voyage' };
const Tag = ({ kind }) => <em className={`pl-tag is-${kind}`}>{TAGS[kind]}</em>;

export default function PlannerForm({ value, onChange }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const num = (k) => (e) => {
    const digits = e.target.value.replace(/[^0-9.]/g, '');
    onChange({ ...value, [k]: digits === '' ? 0 : Number(digits) });
  };
  return (
    <HoloCard as="form" variant="note" className="pl-form" onSubmit={(e) => e.preventDefault()} aria-label="Scenario inputs">
      <h2 className="pl-form-title">Your scenario</h2>
      <p className="pl-legend">Each input is tagged with what it changes. The index forecast depends only on vessel class and horizon.</p>
      <label className="pl-field"><span>Origin hub <Tag kind="voyage" /></span>
        <select value={value.origin} onChange={set('origin')}>{ORIGINS.map((o) => <option key={o}>{o}</option>)}</select></label>
      <label className="pl-field"><span>Destination port <Tag kind="voyage" /></span>
        <select value={value.destination} onChange={set('destination')}>{DESTINATIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
      <MiniMap origin={value.origin} destination={value.destination} />
      <label className="pl-field"><span>Vessel class <Tag kind="forecast" /></span>
        <select value={value.vessel_class} onChange={set('vessel_class')}>
          {VESSEL_CLASSES.map((v) => <option key={v} value={v}>{v} (about {fmt(VESSEL_MAX_DWT[v])} DWT)</option>)}
        </select></label>
      <label className="pl-field"><span>Cargo quantity (MT) <Tag kind="cost" /></span>
        <input inputMode="numeric" value={fmt(value.cargo_quantity_mt)} onChange={num('cargo_quantity_mt')} /></label>
      <label className="pl-field"><span>Reference freight rate (USD per tonne) <Tag kind="cost" />
        <InfoTip label="About the reference rate" text="Enter your current quote. The pre-filled number is a placeholder, not a market rate." /></span>
        <input inputMode="decimal" value={value.reference_rate_usd_per_mt} onChange={num('reference_rate_usd_per_mt')} />
        <small className="pl-hint">Placeholder default, replace with your quote.</small></label>
      <div className="pl-field" role="group" aria-label="Horizon in steps"><span>Horizon (steps) <Tag kind="forecast" /></span>
        <div className="st-chips">
          {HORIZON_STEPS.map((h) => (
            <button key={h} type="button" className={`st-chip${h === value.horizon_steps ? ' is-on' : ''}`} aria-pressed={h === value.horizon_steps}
              onClick={() => onChange({ ...value, horizon_steps: h })}>{h}</button>
          ))}
        </div></div>
      <label className="pl-field"><span>Port congestion (your assumption) <Tag kind="scenario" /></span>
        <select value={value.congestion_level} onChange={set('congestion_level')}>{CONGESTION_LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="pl-field"><span>Vessel availability (your assumption) <Tag kind="scenario" /></span>
        <select value={value.availability_level} onChange={set('availability_level')}>{AVAILABILITY_LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    </HoloCard>
  );
}
