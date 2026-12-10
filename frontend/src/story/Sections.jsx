import { useEffect, useState } from 'react';
import InfoTip from './InfoTip.jsx';
import { ConeChart, WithFallback } from './LazyExtras.jsx';

export function Method({ results }) {
  const p = results.datasets.bdi.protocol;
  return (
    <section id="method" className="st-section" aria-labelledby="method-h">
      <>
        <p className="st-kicker">Data and method</p>
        <h2 id="method-h">What is real, what is simulated, and how it was scored</h2>
        <div className="st-table-wrap">
          <table className="st-table st-table-text">
            <thead><tr><th scope="col">Series</th><th scope="col">Status</th><th scope="col">What it is</th></tr></thead>
            <tbody>
              <tr><th scope="row">Baltic Dry Index (BDI)</th><td className="st-real">Real</td><td>Daily assessed index in points, from Investing.com history.</td></tr>
              <tr><th scope="row">Baltic Capesize Index (BCI)</th><td className="st-real">Real</td><td>Daily assessed index in points, ending March 2025; negative in early 2020.</td></tr>
              <tr><th scope="row">BDRY ETF</th><td className="st-real">Real</td><td>Traded dry-bulk freight ETF in USD/share, used as a stand-in for freight.</td></tr>
              <tr><th scope="row">Brent and USD/INR</th><td className="st-real">Real</td><td>Daily series from FRED (DCOILBRENTEU, DEXINUS), tested as extra LSTM inputs.</td></tr>
              <tr><th scope="row">Route-level freight rates</th><td className="st-sim">Simulated</td><td>Seeded random walk, labelled synthetic, used as the control series.</td></tr>
              <tr><th scope="row">Port congestion</th><td className="st-sim">Simulated</td><td>Assumptions and simulated port data in the legacy dashboard only.</td></tr>
            </tbody>
          </table>
        </div>
        <h3 className="st-h3">Evaluation recipe</h3>
        <ol className="st-list">
          <li>Chronological split (70% train, 10% validation, 20% test) before any scaling.</li>
          <li>A purge gap of {p.purgeRows ?? 60} rows between the segments.</li>
          <li>The scaler is fitted on training rows only.</li>
          <li>Missing values are forward-filled only, never back-filled.</li>
          <li>Early stopping uses the validation block (or walk-forward folds on the indices); the test set is read once.</li>
          <li>Paired moving-block bootstrap of the MAE ratio vs persistence, blocks of {p.bootstrapBlock ?? 20}, {(p.bootstrapResamples ?? 2000).toLocaleString('en-US')} resamples.</li>
        </ol>
      </>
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
      <>
        <p className="st-kicker">Live forecast</p>
        <h2 id="live-h">Where the models see the Baltic Dry Index going</h2>
        {snapshot && (
          <>
            <p className="st-body">
              Precomputed snapshot, as of {snapshot.as_of}. TimesFM gives a 60-step median with a shaded P10 to P90 range; the LSTM
              only produces four outputs (7, 14, 30 and 60 steps), shown as points. Given the results above, treat both as scenarios, not predictions.
            </p>
            <div className="st-panel">
              <div className="st-panel-title">
                <span>{snapshot.target_label}: history and 60-step forecast</span>
                <InfoTip label="About this snapshot" text={`${snapshot.note} ${snapshot.history_note}`} />
              </div>
              <WithFallback height={380}><ConeChart snapshot={snapshot} /></WithFallback>
            </div>
          </>
        )}
        {missing && <p className="st-body" role="status">The live forecast snapshot has not been generated yet. Run backend/training/make_live_forecast.py.</p>}
        {!snapshot && !missing && <p className="st-body" role="status">Loading the snapshot…</p>}
      </>
    </section>
  );
}

export function Limitations() {
  return (
    <section id="limits" className="st-section" aria-labelledby="limits-h">
      <>
        <p className="st-kicker">Limitations</p>
        <h2 id="limits-h">What this does not show</h2>
        <ul className="st-list">
          <li>One test period per dataset, with overlapping windows. Results may not hold in another market regime.</li>
          <li>About two dozen comparisons carry an interval and none were corrected for multiple testing.</li>
          <li>The assessed indices are not tradable prices or route-level rates; BDRY is an ETF stand-in for freight.</li>
          <li>The route-level and port series in the original dashboard are simulated.</li>
          <li>The live forecast is a precomputed snapshot, and its TimesFM band is the raw range, not the calibrated one.</li>
          <li>The BCI data ends in March 2025.</li>
        </ul>
      </>
    </section>
  );
}

export function NextSteps() {
  return (
    <section id="next" className="st-section" aria-labelledby="next-h">
      <>
        <p className="st-kicker">Next steps</p>
        <h2 id="next-h">What would make this more convincing</h2>
        <ul className="st-list">
          <li>More test periods, for example rolling origins across several market regimes, instead of one split per dataset.</li>
          <li>A multiple-testing correction across the comparisons that carry an interval.</li>
          <li>Route-level rates from a real source, to replace the simulated series.</li>
          <li>Refreshing the forecast snapshot on a schedule rather than by hand.</li>
        </ul>
      </>
    </section>
  );
}
