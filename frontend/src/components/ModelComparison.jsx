import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

// Read-only view of static evaluation files in public/.
// Shape: { n_test_windows, horizons: { "7-Day": { <model key>: { mae, rmse,
// mape_pct, directional_accuracy_pct, p10_p90_coverage_pct? } } } }
// directional_accuracy_pct is a percent for every model, or null when the model
// has no direction (persistence).
const DATASETS = [
  {
    id: 'simulated',
    label: 'Simulated route series',
    url: `${import.meta.env.BASE_URL}course_eval_results.json`,
    unit: '$/t',
    axisPrefix: '$',
    tooltipUnit: '/t',
    digits: 3,
    widthDigits: 2,
    errorLabel: 'USD per tonne',
    notice: 'Freight series is simulated (random-walk proxy). A model is useful only if it beats persistence.',
  },
  {
    id: 'real',
    label: 'Real market (BDRY ETF)',
    url: `${import.meta.env.BASE_URL}real_eval_results.json`,
    unit: '$/share',
    axisPrefix: '$',
    tooltipUnit: '/share',
    digits: 3,
    widthDigits: 2,
    errorLabel: 'USD per share',
    notice: 'Real daily prices of the BDRY dry-bulk freight ETF, used as a stand-in for freight. '
      + 'The unit is USD/share, not a route quote in USD/MT.',
  },
  {
    id: 'bdi',
    label: 'Real index (Baltic Dry Index)',
    url: `${import.meta.env.BASE_URL}bdi_eval_results.json`,
    unit: 'points',
    axisPrefix: '',
    tooltipUnit: 'points',
    digits: 1,
    widthDigits: 0,
    errorLabel: 'index points',
    notice: 'Real daily Baltic Dry Index, in index points. It is an assessed index, '
      + 'not a traded price or a route rate, and not in USD/MT or USD/share.',
  },
  {
    id: 'bci',
    label: 'Real index (Baltic Capesize)',
    url: `${import.meta.env.BASE_URL}bci_eval_results.json`,
    unit: 'points',
    axisPrefix: '',
    tooltipUnit: 'points',
    digits: 1,
    widthDigits: 0,
    errorLabel: 'index points',
    notice: 'Real daily Baltic Capesize Index, an assessed index in points, not a traded price or a route rate. '
      + 'The data ends in March 2025, and the index was negative in early 2020, so percentage errors are not shown.',
  },
];
const HORIZONS = [7, 14, 30, 60];

// Display order and labels; keys match the JSON exactly.
const MODELS = [
  { key: 'persistence', label: 'Persistence (baseline)', color: 'var(--text-faint)' },
  { key: 'holt', label: 'Holt', color: 'var(--border-strong)' },
  { key: 'lstm (old)', label: 'Original LSTM', color: 'var(--state-warn)' },
  { key: 'lstm_v2', label: 'LSTM v2 (leakage-safe)', color: 'var(--navy-slate)' },
  { key: 'lstm_v3', label: 'LSTM v3 (tuned on validation)', color: 'var(--navy-light, #7a8fb5)' },
  { key: 'lstm_wf', label: 'LSTM (walk-forward tuned)', color: 'var(--navy-light, #7a8fb5)' },
  { key: 'lstm_macro', label: 'LSTM + macro inputs (exploratory)', color: 'var(--state-warn)' },
  { key: 'timesfm', label: 'TimesFM (zero-shot)', color: 'var(--teal-primary)' },
  { key: 'persistence+drift', label: 'Persistence + drift', color: 'var(--text-muted)' },
];

const isNum = (value) => typeof value === 'number' && Number.isFinite(value);
const fmt = (value, digits, empty = '-') => (isNum(value) ? value.toFixed(digits) : empty);

function isValid(payload) {
  return Boolean(payload && typeof payload === 'object' && payload.horizons
    && typeof payload.horizons === 'object');
}

export default function ModelComparison() {
  const [datasetId, setDatasetId] = useState('simulated');
  const [payloads, setPayloads] = useState({});
  const [failedIds, setFailedIds] = useState({});
  const [horizon, setHorizon] = useState(30);
  const [hideLstm, setHideLstm] = useState(false);

  const dataset = DATASETS.find((d) => d.id === datasetId);
  const data = payloads[datasetId] ?? null;
  const failed = Boolean(failedIds[datasetId]);

  useEffect(() => {
    let active = true;
    DATASETS.forEach(({ id, url }) => {
      fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json();
        })
        .then((payload) => {
          if (!active) return;
          if (isValid(payload)) setPayloads((prev) => ({ ...prev, [id]: payload }));
          else setFailedIds((prev) => ({ ...prev, [id]: true }));
        })
        .catch(() => {
          if (active) setFailedIds((prev) => ({ ...prev, [id]: true }));
        });
    });
    return () => {
      active = false;
    };
  }, []);

  const rows = useMemo(() => {
    const block = data?.horizons?.[`${horizon}-Day`];
    if (!block) return [];
    const baselineMae = block.persistence?.mae;
    return MODELS.filter((model) => block[model.key]).map((model) => {
      const metrics = block[model.key];
      const macroNotSelected = model.key === 'lstm_macro' && data?.lstm_macro?.chosen?.inputs === 'bdi_only';
      return {
        ...model,
        label: macroNotSelected ? `${model.label}, macro not selected` : model.label,
        mae: metrics.mae,
        rmse: metrics.rmse,
        mape: metrics.mape_pct,
        direction: metrics.directional_accuracy_pct,
        coverage: metrics.p10_p90_coverage_pct,
        coverageCal: metrics.p10_p90_coverage_calibrated_pct,
        width: metrics.p10_p90_band_width,
        widthCal: metrics.p10_p90_band_width_calibrated,
        ci: metrics.mae_ratio_ci95,
        ratio: metrics.mae_ratio_vs_persistence,
        sigBetter: Boolean(metrics.significantly_better),
        multiple: isNum(baselineMae) && baselineMae > 0 ? metrics.mae / baselineMae : null,
        isBaseline: model.key === 'persistence',
      };
    });
  }, [data, horizon]);

  const baselineMae = rows.find((row) => row.isBaseline)?.mae;
  const hasCi = rows.some((row) => Array.isArray(row.ci));
  const hasOldLstm = rows.some((row) => row.key === 'lstm (old)');

  // Chart-only filter: the table below always lists every model.
  const chartRows = useMemo(
    () => (hideLstm ? rows.filter((row) => row.key !== 'lstm (old)') : rows),
    [rows, hideLstm],
  );
  // Axis max comes from the plotted data (with 10% headroom), so hiding a
  // tall bar rescales the axis to what is left.
  const yMax = useMemo(() => {
    const peak = Math.max(0, ...chartRows.map((row) => row.mae).filter(isNum), baselineMae ?? 0);
    return peak > 0 ? Math.ceil(peak * 1.1 * 10) / 10 : 1;
  }, [chartRows, baselineMae]);

  return (
    <div className="workspace-section-boundary">
      <div className="constrained-section-inner">
        <section className="cmp-section" id="model-comparison">
          <div className="cmp-header">
            <div>
              <span className="section-eyebrow-tag">Model Evaluation</span>
              <h2 className="section-heading-primary">Model comparison: LSTM vs TimesFM vs baselines</h2>
              <p className="cmp-lede">
                Every model forecasts the same held-out test windows
                {isNum(data?.n_test_windows) ? ` (${data.n_test_windows})` : ''}; error is measured in{' '}
                {dataset.errorLabel} against the value that actually occurred {horizon} rows ahead.
              </p>
            </div>
            <div className="cmp-horizons" role="group" aria-label="Dataset">
              {DATASETS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`cmp-horizon-btn${d.id === datasetId ? ' cmp-horizon-active' : ''}`}
                  aria-pressed={d.id === datasetId}
                  onClick={() => setDatasetId(d.id)}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="cmp-horizons" role="group" aria-label="Forecast horizon">
              {HORIZONS.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={`cmp-horizon-btn${h === horizon ? ' cmp-horizon-active' : ''}`}
                  aria-pressed={h === horizon}
                  onClick={() => setHorizon(h)}
                >
                  {h}d
                </button>
              ))}
            </div>
          </div>

          <div className="cmp-notice" role="note">
            {dataset.notice}
          </div>

          {failed && (
            <p className="cmp-message" role="status">
              Model comparison data could not be loaded.
            </p>
          )}
          {!failed && !data && <p className="cmp-message" role="status">Loading model comparison…</p>}
          {!failed && data && rows.length === 0 && (
            <p className="cmp-message" role="status">No results are available for a {horizon}-day horizon.</p>
          )}

          {rows.length > 0 && (
            <>
              <div className="cmp-chart-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div className="cmp-chart-title">Mean absolute error ({dataset.errorLabel}), {horizon}-step horizon</div>
                  {hasOldLstm && (
                    <label
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', cursor: 'pointer' }}
                    >
                      <input
                        type="checkbox"
                        checked={hideLstm}
                        onChange={(event) => setHideLstm(event.target.checked)}
                      />
                      Hide original LSTM
                    </label>
                  )}
                </div>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={chartRows} margin={{ top: 12, right: 76, bottom: 8, left: 0 }}>
                    <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                      interval={0}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                      domain={[0, yMax]}
                      tickFormatter={(value) => `${dataset.axisPrefix}${value}`}
                    />
                    <Tooltip
                      formatter={(value) => [`${dataset.axisPrefix}${Number(value).toFixed(dataset.digits)} ${dataset.tooltipUnit}`, 'MAE']}
                      cursor={{ fill: 'var(--bg-subtle)' }}
                    />
                    {isNum(baselineMae) && (
                      <ReferenceLine
                        y={baselineMae}
                        stroke="var(--text-secondary)"
                        strokeDasharray="4 4"
                        label={{ value: 'persistence', position: 'right', fontSize: 10, fill: 'var(--text-secondary)' }}
                      />
                    )}
                    <Bar dataKey="mae" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                      {rows.map((row) => (
                        <Cell key={row.key} fill={row.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="cmp-table-wrap">
                <table className="cmp-table">
                  <thead>
                    <tr>
                      <th scope="col">Model</th>
                      <th scope="col">MAE ({dataset.unit})</th>
                      <th scope="col">RMSE ({dataset.unit})</th>
                      <th scope="col">MAPE (%)</th>
                      <th scope="col">Direction (%)</th>
                      <th scope="col">MAE vs persistence{hasCi ? ' (95% interval)' : ''}</th>
                      <th scope="col">P10-P90 coverage (%)</th>
                      <th scope="col">Calibrated coverage (%)</th>
                      <th scope="col">Band width ({dataset.unit}), raw / cal.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.key} className={row.isBaseline ? 'cmp-row-baseline' : undefined}>
                        <th scope="row">
                          <span className="cmp-swatch" style={{ background: row.color }} aria-hidden="true" />
                          {row.label}
                        </th>
                        <td>{fmt(row.mae, dataset.digits)}</td>
                        <td>{fmt(row.rmse, dataset.digits)}</td>
                        <td>{fmt(row.mape, 2, 'n/a')}</td>
                        <td>{fmt(row.direction, 1, 'n/a')}</td>
                        <td
                          className={(Array.isArray(row.ci) ? row.sigBetter : isNum(row.multiple) && row.multiple < 1)
                            ? 'cmp-better' : undefined}
                          title={Array.isArray(row.ci) && row.sigBetter ? 'Interval entirely below 1.00' : undefined}
                        >
                          {isNum(row.multiple) ? `${row.multiple.toFixed(2)}×` : '-'}
                          {Array.isArray(row.ci) && ` [${row.ci[0].toFixed(2)}, ${row.ci[1].toFixed(2)}]`}
                          {Array.isArray(row.ci) && row.sigBetter && ' ✓'}
                        </td>
                        <td>{fmt(row.coverage, 1)}</td>
                        <td>{fmt(row.coverageCal, 1)}</td>
                        <td>
                          {isNum(row.width)
                            ? `${row.width.toFixed(dataset.widthDigits)} / ${fmt(row.widthCal, dataset.widthDigits)}`
                            : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="cmp-footnote">
                Differences of a few percent are not statistically significant: test windows overlap,
                and there is a single test period.
              </p>
              {hasCi && (
                <p className="cmp-footnote">
                  The interval is a paired moving-block bootstrap (blocks of 20, 2,000 resamples) of the model&apos;s
                  MAE divided by persistence MAE. A model counts as better only if the whole interval is below 1.00.
                </p>
              )}
              {rows.some((row) => row.key === 'lstm_macro') && (
                <p className="cmp-footnote">
                  Exploratory: &quot;LSTM + macro inputs&quot; adds Brent and USD/INR as inputs and was not corrected for
                  multiple comparisons.
                  {data?.lstm_macro?.chosen?.inputs === 'bdi_only'
                    ? ' The variant selected on the walk-forward folds used Baltic Dry Index inputs only.'
                    : ' The variant selected on the walk-forward folds used the macro inputs.'}
                </p>
              )}
              <p className="cmp-footnote">
                Calibrated range: TimesFM&apos;s P10-P90 band rescaled per horizon (split conformal, 80% target),
                fitted on pre-test windows only and applied once to the test windows.
              </p>
              <p className="cmp-footnote">
                Error vs persistence is MAE divided by persistence MAE; below 1.00× means the model beat
                persistence on that measure. Persistence never predicts a direction, so it has none.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
