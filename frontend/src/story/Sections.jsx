import { useEffect, useState } from 'react';
import HoloCard, { HoloGrid } from './HoloCard.jsx';
import InfoTip from './InfoTip.jsx';
import { ConeChart, WithFallback } from './LazyExtras.jsx';

const SERIES = [
  ['Baltic Dry Index (BDI)', true, 'Daily assessed index in points, from Investing.com history.'],
  ['Baltic Capesize Index (BCI)', true, 'Daily assessed index in points, ending March 2025; negative in early 2020.'],
  ['Baltic Panamax and Handysize (BPI, BHSI)', true, 'Daily assessed indices in points, ending March 2025; added as further checks.'],
  ['BDRY ETF', true, 'Traded dry-bulk freight ETF in USD/share, used as a stand-in for freight.'],
  ['Brent and USD/INR', true, 'Daily series from FRED (DCOILBRENTEU, DEXINUS), tested as extra LSTM inputs.'],
  ['Route-level freight rates', false, 'Seeded random walk, labelled synthetic, used as the control series.'],
  ['Port congestion', false, 'Assumptions and simulated port data in the legacy dashboard only.'],
];

export function Method({ results }) {
  const p = results.datasets.bdi.protocol;
  const real = SERIES.filter((s) => s[1]).length;
  const pct = (v, d) => `${Math.round((v ?? d) * 100)}%`;
  const steps = [
    ['Chronological split', `${pct(p.trainFrac, 0.7)} train, ${pct(p.valFrac, 0.1)} validation, the rest test, split before any scaling.`],
    ['Purge gaps', `${p.purgeRows ?? 60} rows are dropped between the segments.`],
    ['Train-only scaler', 'The scaler is fitted on training rows only.'],
    ['Forward-fill only', 'Missing values are never back-filled from later rows.'],
    ['Early stopping', 'Uses the validation block (or walk-forward folds); the test set is read once.'],
    ['Paired bootstrap', `Moving-block bootstrap of the MAE ratio vs persistence: blocks of ${p.bootstrapBlock ?? 20}, ${(p.bootstrapResamples ?? 2000).toLocaleString('en-US')} resamples.`],
  ];
  return (
    <section id="method" className="st-section" aria-labelledby="method-h">
      <p className="st-kicker">Data and method</p>
      <h2 id="method-h">What is real, what is simulated, and how it was scored</h2>
      <HoloGrid cols={2} className="holo-compact">
        <HoloCard variant="stat" value={real} label="real series: indices, ETF and macro inputs" />
        <HoloCard variant="stat" value={SERIES.length - real} label="simulated series: route rates and port congestion" />
      </HoloGrid>
      <div className="st-table-wrap">
        <table className="st-table st-table-text">
          <thead><tr><th scope="col">Series</th><th scope="col">Status</th><th scope="col">What it is</th></tr></thead>
          <tbody>
            {SERIES.map(([name, isReal, what]) => (
              <tr key={name}><th scope="row">{name}</th><td className={isReal ? 'st-real' : 'st-sim'}>{isReal ? 'Real' : 'Simulated'}</td><td>{what}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="st-h3">Evaluation recipe</h3>
      <HoloGrid cols={3}>
        {steps.map(([title, text], i) => <HoloCard key={title} step={i + 1} title={title}>{text}</HoloCard>)}
      </HoloGrid>
    </section>
  );
}

export function LiveForecast() {
  const [snapshot, setSnapshot] = useState(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let active = true;
    fetch(`${import.meta.env.BASE_URL}live_forecast_bdi.json`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((j) => active && setSnapshot(j))
      .catch(() => active && setMissing(true));
    return () => { active = false; };
  }, []);

  return (
    <section id="live" className="st-section" aria-labelledby="live-h">
      <p className="st-kicker">Live forecast</p>
      <h2 id="live-h">Where the models see the Baltic Dry Index going</h2>
      {snapshot && (
        <>
          <p className="st-body">Precomputed snapshot, as of {snapshot.as_of}.</p>
          <div className="st-panel">
            <div className="st-panel-title">
              <span>{snapshot.target_label}: history and 60-step forecast</span>
              <InfoTip label="About this snapshot" text={`${snapshot.note} ${snapshot.history_note}`} />
            </div>
            <WithFallback height={380}><ConeChart snapshot={snapshot} /></WithFallback>
          </div>
          <HoloGrid cols={3}>
            <HoloCard title="The cone" lead="One forecast path.">TimesFM&apos;s median for the next 60 steps, drawn in lime after the recent history.</HoloCard>
            <HoloCard title="The band" lead="Wider means less certain.">The shaded area is TimesFM&apos;s raw P10 to P90 range, not a calibrated guarantee.</HoloCard>
            <HoloCard title="The LSTM points" lead="Four outputs only.">The LSTM predicts at 7, 14, 30 and 60 steps. The dashed line just joins them.</HoloCard>
          </HoloGrid>
          <HoloGrid cols={1}>
            <HoloCard variant="warning" title="Scenarios, not predictions" lead="Treat both as scenarios.">The tested results show at most a small edge over repeating the last value, and only at short horizons.</HoloCard>
          </HoloGrid>
        </>
      )}
      {missing && <p className="st-body" role="status">The live forecast snapshot has not been generated yet. Run backend/training/make_live_forecast.py.</p>}
      {!snapshot && !missing && <p className="st-body" role="status">Loading the snapshot…</p>}
    </section>
  );
}

export function Limitations() {
  const items = [
    ['One test period', 'Each dataset has a single test period with overlapping windows. Results may not hold in another market regime.'],
    ['No multiple-testing fix', 'About two dozen comparisons carry an interval, and none were corrected for multiple testing.'],
    ['Indices are not rates', 'The assessed indices are not tradable prices or route-level rates; BDRY is an ETF stand-in for freight.'],
    ['Simulated control', 'The route-level and port series in the original dashboard are simulated.'],
    ['Snapshot, not live', 'The forecast is precomputed, and its TimesFM band is the raw range, not the calibrated one.'],
    ['BCI ends early', 'The Baltic Capesize data ends in March 2025.'],
  ];
  return (
    <section id="limits" className="st-section" aria-labelledby="limits-h">
      <p className="st-kicker">Limitations</p>
      <h2 id="limits-h">What this does not show</h2>
      <HoloGrid cols={3}>
        {items.map(([title, text]) => <HoloCard key={title} variant="warning" title={title}>{text}</HoloCard>)}
      </HoloGrid>
    </section>
  );
}

export function NextSteps() {
  const items = [
    ['More test periods', 'Rolling origins across several market regimes, instead of one split per dataset.'],
    ['Multiple-testing correction', 'Adjust the intervals across all comparisons that carry one.'],
    ['Real route rates', 'Replace the simulated route series with a real source.'],
    ['Scheduled refresh', 'Regenerate the forecast snapshot on a schedule rather than by hand.'],
  ];
  return (
    <section id="next" className="st-section" aria-labelledby="next-h">
      <p className="st-kicker">Next steps</p>
      <h2 id="next-h">What would make this more convincing</h2>
      <HoloGrid cols={4}>
        {items.map(([title, text]) => <HoloCard key={title} variant="note" title={title}>{text}</HoloCard>)}
      </HoloGrid>
    </section>
  );
}
