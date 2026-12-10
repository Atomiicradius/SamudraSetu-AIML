import HoloCard from '../story/HoloCard.jsx';

export const money = (n) => `${n < 0 ? '\u2212' : ''}$${Math.round(Math.abs(n)).toLocaleString('en-US')}`;

export default function CostImpact({ rows, cargoMt, rate }) {
  return (
    <HoloCard variant="info" title="Cost impact" className="pl-cost">
      Cargo {cargoMt.toLocaleString('en-US')} MT × reference rate ${rate} per tonne × percent change.
      This applies the model's expected percent move to your reference rate; the route rate itself is not forecast.
      <span className="pl-table-wrap"><table className="pl-table">
        <thead><tr><th scope="col">Model</th><th scope="col">Low (P10)</th><th scope="col">Mid</th><th scope="col">High (P90)</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.key}><th scope="row">{r.label}</th>
            <td>{r.low != null ? money(r.low) : '–'}</td><td>{money(r.mid)}</td><td>{r.high != null ? money(r.high) : '–'}</td></tr>
        ))}</tbody>
      </table></span>
    </HoloCard>
  );
}
