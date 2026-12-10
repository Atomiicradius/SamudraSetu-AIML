import { useEffect, useState } from 'react';
import { DATASET_ORDER, HORIZONS, formatCi, formatRatio } from '../data/loadResults.js';
import { modelColor } from './charts/explorerOption.js';
import { ExplorerChart, WithFallback } from './LazyExtras.jsx';
import Reveal from './Reveal.jsx';

const ORDER = ['persistence', 'drift', 'holt', 'lstm_leaky', 'lstm_v2', 'lstm_v3', 'lstm_wf', 'timesfm'];
const fmt = (v, d) => (v == null ? '-' : v.toFixed(d));

export default function Explorer({ results }) {
  const [id, setId] = useState('bdi');
  const [horizon, setHorizon] = useState(7);
  const [hoverId, setHoverId] = useState(null);
  const [racing, setRacing] = useState(false);

  // Race mode: step through the four horizons, then stop on the last one.
  useEffect(() => {
    if (!racing) return undefined;
    let i = HORIZONS.indexOf(horizon);
    const timer = setInterval(() => {
      i += 1;
      if (i >= HORIZONS.length) { clearInterval(timer); setRacing(false); return; }
      setHorizon(HORIZONS[i]);
    }, 1700);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [racing]);
  const dataset = results.datasets[id];
  const models = dataset.horizons[horizon].models;
  const rows = ORDER.filter((m) => models[m]).map((m) => ({
    ...models[m], color: modelColor(models[m]),
  }));
  const hasCi = dataset.hasCi;

  return (
    <section id="explorer" className="st-section" aria-labelledby="explorer-h">
      <Reveal>
        <p className="st-kicker">Explorer</p>
        <h2 id="explorer-h">Compare every model on every dataset</h2>
        <p className="st-body">
          Every model forecasts the same held-out test windows ({dataset.nTestWindows} here) and is scored against what
          actually happened {horizon} steps later, in {dataset.unitLong}.
        </p>
        <div className="st-controls">
          <div className="st-chips" role="group" aria-label="Dataset">
            {DATASET_ORDER.map((d) => (
              <button key={d} type="button" className={`st-chip${d === id ? ' is-on' : ''}`} aria-pressed={d === id} onClick={() => setId(d)}>
                {results.datasets[d].label}
              </button>
            ))}
          </div>
          <div className="st-chips" role="group" aria-label="Horizon in steps">
            {HORIZONS.map((h) => (
              <button key={h} type="button" className={`st-chip${h === horizon ? ' is-on' : ''}`} aria-pressed={h === horizon} onClick={() => { setRacing(false); setHorizon(h); }}>
                {h} steps
              </button>
            ))}
            <button type="button" className={`st-chip st-race${racing ? ' is-on' : ''}`} aria-pressed={racing}
              onClick={() => { if (!racing) setHorizon(HORIZONS[0]); setRacing((r) => !r); }}>
              {racing ? 'Stop' : '\u25b6 Race horizons'}
            </button>
          </div>
        </div>
        <p className="st-callout" role="note">{dataset.note}</p>

        <div className="st-panel">
          <WithFallback height={300}>
            <ExplorerChart dataset={dataset} horizon={horizon} hoverId={hoverId} onHover={setHoverId} height={340}
              label={`Error as a multiple of persistence by model, ${dataset.label}, ${horizon} steps`} />
          </WithFallback>
        </div>

        <div className="st-table-wrap">
          <table className="st-table">
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">MAE ({dataset.unit})</th>
                <th scope="col">vs persistence{hasCi ? ' (95% interval)' : ''}</th>
                <th scope="col">Direction (%)</th>
                <th scope="col">P10-P90 coverage (%)</th>
                <th scope="col">Calibrated coverage (%)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const better = Boolean(r.ci) && r.significantlyBetter && r.ci[1] < 1;
                return (
                  <tr key={r.id} className={`${r.id === 'persistence' ? 'is-baseline' : ''}${hoverId === r.id ? ' is-hover' : ''}`}
                    onMouseEnter={() => setHoverId(r.id === 'persistence' ? null : r.id)} onMouseLeave={() => setHoverId(null)}>
                    <th scope="row"><span className="st-swatch" style={{ background: r.color }} aria-hidden="true" />{r.label}</th>
                    <td>{fmt(r.mae, dataset.digits)}</td>
                    <td className={better ? 'is-better' : undefined}>
                      {formatRatio(r.ratio, 2)} {formatCi(r)}{better ? ' \u2713' : ''}
                    </td>
                    <td>{fmt(r.direction, 1) === '-' ? 'n/a' : fmt(r.direction, 1)}</td>
                    <td>{fmt(r.coverage, 1)}</td>
                    <td>{fmt(r.coverageCalibrated, 1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="st-notes">
          {dataset.macro?.inputs === 'bdi_only' && (
            <p>Brent and USD/INR were tested as extra LSTM inputs. Walk-forward selection rejected them (no macro variant beat persistence), so the final model uses BDI history only.</p>
          )}
          {hasCi
            ? <p>A tick appears only when the whole 95% interval is below 1.00. The interval comes from a paired moving-block bootstrap (blocks of {dataset.protocol.bootstrapBlock}, {dataset.protocol.bootstrapResamples?.toLocaleString('en-US')} resamples) of the model&apos;s MAE divided by persistence MAE.</p>
            : <p>This dataset has no bootstrap interval, so no model is marked as better than persistence.</p>}
          <p>Differences of a few percent are not statistically significant: test windows overlap, and there is a single test period.</p>
          <p>Calibrated coverage is TimesFM&apos;s P10 to P90 range rescaled per horizon (split conformal, 80% target), fitted on pre-test windows only and applied once to the test windows.</p>
          <p>Persistence never predicts a direction, so its direction accuracy is n/a. Error vs persistence is MAE divided by persistence MAE.</p>
        </div>
      </Reveal>
    </section>
  );
}
