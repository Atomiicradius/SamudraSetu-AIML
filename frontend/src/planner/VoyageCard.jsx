import HoloCard from '../story/HoloCard.jsx';
import Ticker from './Ticker.jsx';
import { VOYAGE, voyage } from './plannerMath.js';

export default function VoyageCard({ origin, destination, horizon, onUseClosest }) {
  const v = voyage(origin, destination);
  return (
    <HoloCard variant="info" raw title={`Voyage: ${origin} to ${destination}`} className="pl-voyage">
      <div className="pl-voyage-body">
        <div className="pl-voyage-stats">
          <div><b><Ticker value={v.nm} /></b><span>nautical miles</span></div>
          <div><b><Ticker value={v.days} format={(n) => n.toFixed(1)} /></b><span>days at {VOYAGE.speedKnots} knots</span></div>
          <div><b><Ticker value={v.steps} format={(n) => n.toFixed(1)} /></b><span>business-day steps</span></div>
        </div>
        <p className="pl-note">Calculated from distance, not forecast. Great-circle distance and an assumed speed of {VOYAGE.speedKnots} knots, so real routing will be longer.</p>
        <p className="pl-note">Closest forecast horizon: <b>{v.closest} steps</b>.
          {' '}<button type="button" className="st-chip" disabled={horizon === v.closest} onClick={() => onUseClosest(v.closest)}>Use closest horizon</button></p>
      </div>
    </HoloCard>
  );
}
