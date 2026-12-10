import HoloCard from '../story/HoloCard.jsx';
import Ticker from './Ticker.jsx';

export const money = (n) => `${n < 0 ? '−' : ''}$${Math.round(Math.abs(n)).toLocaleString('en-US')}`;

export default function CostImpact({ rows, cargoMt, rate, summary }) {
  return (
    <HoloCard variant="info" raw title="Cost impact" className="pl-cost">
      <p className="pl-lede">Cargo {cargoMt.toLocaleString('en-US')} MT × reference rate ${rate} per tonne × percent change.
      This applies the model's expected percent move to your reference rate; the route rate itself is not forecast.</p>
      <span className="pl-table-wrap"><table className="pl-table">
        <thead><tr><th scope="col">Model</th><th scope="col">Low (P10)</th><th scope="col">Mid</th><th scope="col">High (P90)</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.key}><th scope="row">{r.label}</th>
            <td>{r.low != null ? <Ticker value={r.low} format={money} /> : '–'}</td>
            <td><Ticker value={r.mid} format={money} /></td>
            <td>{r.high != null ? <Ticker value={r.high} format={money} /> : '–'}</td></tr>
        ))}</tbody>
      </table></span>
      <span className="pl-table-wrap"><table className="pl-table pl-summary" aria-label={`Totals for ${summary.label}`}>
        <tbody>
          <tr><th scope="row">Model cost impact (mid), {summary.label}</th><td data-testid="sum-model"><Ticker value={summary.model} format={money} /></td></tr>
          <tr><th scope="row">Scenario adjustment (your assumption)</th><td data-testid="sum-scenario"><Ticker value={summary.scenario} format={money} /></td></tr>
          <tr className="is-total"><th scope="row">Total shown</th><td data-testid="sum-total"><Ticker value={summary.total} format={money} /></td></tr>
        </tbody>
      </table></span>
    </HoloCard>
  );
}
