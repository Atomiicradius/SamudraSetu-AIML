import HoloCard, { HoloGrid } from '../story/HoloCard.jsx';
import { testedRow, testedText } from './plannerMath.js';

const pctText = (p) => `${p >= 0 ? '+' : '\u2212'}${Math.abs(p).toFixed(2)}%`;

export default function ModelCards({ forecasts, results, code, h, unit }) {
  return (
    <HoloGrid cols={2} className="pl-cards">
      {forecasts.map((f) => {
        const row = testedRow(results, code, f.key, h);
        return (
          <HoloCard key={f.key} title={f.label} className="pl-model" style={{ '--model': f.color }}>
            <span className="pl-model-value">{Math.round(f.value).toLocaleString('en-US')} <small>{unit}</small></span>
            <span className="pl-model-pct">{pctText(f.pct)} from the last value</span>
            {f.p10 != null && <span className="pl-model-pct">P10–P90: {Math.round(f.p10).toLocaleString('en-US')} to {Math.round(f.p90).toLocaleString('en-US')}</span>}
            <span className="pl-model-test"><b>Tested:</b> {testedText(row, f.key)}</span>
          </HoloCard>
        );
      })}
    </HoloGrid>
  );
}
