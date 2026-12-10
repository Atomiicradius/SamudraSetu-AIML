import { HORIZONS, countIntervalComparisons, formatCi, formatRatio, significantWins } from '../data/loadResults.js';
import Chapter from './Chapter.jsx';
import CountUp from './CountUp.jsx';
import { LazyCoverageChart, LazyRatioChart } from './LazyChart.jsx';
import Reveal from './Reveal.jsx';
import { allAboveOne, anyWinBeyond, biasShareRange, ratioAt, ratioRange, rowAt, winsFor } from './storyMath.js';

const MODEL = {
  leaky: { id: 'lstm_leaky', label: 'First LSTM (leaky)', family: 'leaky' },
  holt: { id: 'holt', label: 'Holt', family: 'holt' },
  v2: { id: 'lstm_v2', label: 'LSTM v2', family: 'lstm' },
  v3: { id: 'lstm_v3', label: 'LSTM v3', family: 'lstm', color: '#BAE6FD' },
  wf: { id: 'lstm_wf', label: 'LSTM', family: 'lstm' },
  tfm: { id: 'timesfm', label: 'TimesFM', family: 'timesfm' },
};

function Layout({ id, n, title, kicker, text, visual, hold }) {
  return (
    <Chapter id={id} labelledBy={`${id}-h`} hold={hold}>
      <p className="st-kicker">Chapter {n}{kicker ? ` \u00b7 ${kicker}` : ''}</p>
      <h2 id={`${id}-h`}>{title}</h2>
      <div className="st-split">
        <div className="st-text">{text}</div>
        <div className="st-panel">{visual}</div>
      </div>
    </Chapter>
  );
}

function Stat({ label, children }) {
  return (
    <div className="st-stat">
      <div className="st-stat-value">{children}</div>
      <div className="st-stat-label">{label}</div>
    </div>
  );
}

const pct = (ratio) => Math.abs((1 - ratio) * 100);
const D = (results, id) => results.datasets[id];

export function Chapter1({ results, facts }) {
  const sim = D(results, 'simulated');
  const range = ratioRange(sim, 'lstm_leaky');
  const f = facts.first_model;
  return (
    <Layout id="ch1" n={1} kicker="The first model, and why it looked good" title="A confident forecast that did not deserve trust"
      text={(
        <>
          <p className="st-body">
            The first LSTM looked impressive on the dashboard: it forecast the Australia to Paradip rate rising from
            {' '}{f.current_rate.toFixed(2)} to {f.p50_forecast.toFixed(2)} {f.unit} over {f.horizon_steps} steps, a rise of
            {' '}<strong>{f.pct_change.toFixed(1)}%</strong>, and the app said &ldquo;{f.decision}&rdquo;.
          </p>
          <p className="st-body">It leaked, in three ways:</p>
          <ul className="st-list">{f.leaks.map((l) => <li key={l}>{l}</li>)}</ul>
          <div className="st-stats">
            <Stat label="lowest error multiple vs persistence"><CountUp value={range.min} decimals={1} suffix="×" /></Stat>
            <Stat label="highest error multiple vs persistence"><CountUp value={range.max} decimals={1} suffix="×" /></Stat>
          </div>
          <p className="st-body">
            Scored on the same windows as the simple baseline, the first model was several times worse than repeating
            the last value, at every horizon.
          </p>
        </>
      )}
      visual={<LazyRatioChart dataset={sim} models={[MODEL.leaky]} height={320} label="First LSTM error as a multiple of persistence on the simulated series" />}
    />
  );
}

export function Chapter2({ results }) {
  const sim = D(results, 'simulated');
  const tfm30 = ratioAt(sim, 30, 'timesfm');
  const tfm60 = ratioAt(sim, 60, 'timesfm');
  const v2range = ratioRange(sim, 'lstm_v2');
  return (
    <Layout id="ch2" n={2} kicker="The honest rebuild" title="Fix the leaks and persistence still wins"
      text={(
        <>
          <p className="st-body">
            We rebuilt the LSTM so the split happens before scaling, the scaler sees only training rows, gaps are only
            forward-filled, and early stopping uses a separate validation block. TimesFM, a pretrained model, runs
            zero-shot with no training on our data.
          </p>
          <p className="st-body">
            On the simulated route series, a seeded random walk built to be unforecastable, the leakage-safe LSTM v2 is
            {' '}<strong>{formatRatio(v2range.min)} to {formatRatio(v2range.max)}</strong> persistence. TimesFM
            is at {formatRatio(tfm30, 3)} at 30 steps and {formatRatio(tfm60, 3)} at 60, a margin of about
            {' '}{pct(tfm30).toFixed(1)}% and {pct(tfm60).toFixed(1)}% that we cannot separate from noise.
          </p>
          <p className="st-body">That is the expected result: on a random walk nothing can beat the last value, on average.</p>
        </>
      )}
      visual={<LazyRatioChart dataset={sim} models={[MODEL.holt, MODEL.v2, MODEL.tfm]} height={320} label="Error multiple vs persistence on the simulated series" />}
    />
  );
}

export function Chapter3({ results }) {
  const bdry = D(results, 'bdry');
  const v2 = ratioRange(bdry, 'lstm_v2');
  const tfm = ratioRange(bdry, 'timesfm');
  const tfmCov = HORIZONS.map((h) => rowAt(bdry, h, 'timesfm').coverage);
  return (
    <Layout id="ch3" n={3} kicker="Real market data, BDRY" title="The first real series: persistence still wins"
      text={(
        <>
          <p className="st-body">
            BDRY is a traded dry-bulk freight ETF, priced in {bdry.unit}. It is a stand-in for freight, not a route
            quote. {bdry.nTestWindows} test windows, scored once.
          </p>
          <p className="st-body">
            TimesFM comes close ({formatRatio(tfm.min)} to {formatRatio(tfm.max)} persistence){allAboveOne(bdry, 'timesfm') ? ' but is never ahead' : ''}. The
            leakage-safe LSTM v2 is clearly worse, {formatRatio(v2.min, 1)} to {formatRatio(v2.max, 1)}. Its P10 to P90
            range holds only {Math.min(...tfmCov).toFixed(0)}% to {Math.max(...tfmCov).toFixed(0)}% of outcomes, where 80% was the target.
          </p>
        </>
      )}
      visual={<LazyRatioChart dataset={bdry} models={[MODEL.holt, MODEL.v2, MODEL.tfm]} height={320} label="Error multiple vs persistence on BDRY" />}
    />
  );
}

export function Chapter4({ results, facts }) {
  const bdry = D(results, 'bdry');
  const share = biasShareRange(facts);
  const d = facts.diagnosis_bdry.mean_log_return_30_steps;
  const v3Above = allAboveOne(bdry, 'lstm_v3');
  const v3r = ratioRange(bdry, 'lstm_v3');
  return (
    <Layout id="ch4" n={4} kicker="Diagnosing the LSTM" title="The error was mostly a wrong guess about direction"
      text={(
        <>
          <p className="st-body">
            Squared bias made up <strong><CountUp value={share.min} decimals={0} suffix="%" /> to <CountUp value={share.max} decimals={0} suffix="%" /></strong>{' '}
            of LSTM v2&rsquo;s test error. In the validation block, prices fell (mean 30-step log-return {d.validation.actual.toFixed(2)}),
            and the model learned &ldquo;prices fall&rdquo; ({d.validation.predicted.toFixed(2)} predicted). In the test block prices rose
            ({d.test.actual >= 0 ? '+' : ''}{d.test.actual.toFixed(2)} actual) and it still predicted {d.test.predicted.toFixed(2)}.
          </p>
          <p className="st-body">
            LSTM v3 uses an L1 loss and a shrinkage factor on its predicted returns, both chosen on validation only. It
            improves a lot ({formatRatio(v3r.min, 1)} to {formatRatio(v3r.max, 1)} persistence)
            {v3Above ? ' but is still worse than the baseline at every horizon' : ''}. Validation was a single falling stretch, so it
            was a poor guide to the test period.
          </p>
        </>
      )}
      visual={<LazyRatioChart dataset={bdry} models={[MODEL.v2, MODEL.v3]} height={320} label="LSTM v2 and v3 error multiple vs persistence on BDRY" />}
    />
  );
}

export function Chapter5({ results }) {
  const bdi = D(results, 'bdi');
  const lstm7 = rowAt(bdi, 7, 'lstm_wf');
  const tfm7 = rowAt(bdi, 7, 'timesfm');
  const wins = significantWins(bdi);
  const beyond = anyWinBeyond(bdi, 7);
  return (
    <Layout id="ch5" n={5} kicker="BDI, the first real edge" title="A small gain at 7 steps, and nothing beyond"
      text={(
        <>
          <p className="st-body">
            The Baltic Dry Index is an assessed index in {bdi.unit}, with {bdi.nTestWindows} test windows. The LSTM was
            chosen on four walk-forward folds, not a single validation block, and a paired block bootstrap puts an interval on every ratio.
          </p>
          <div className="st-stats">
            <Stat label={`LSTM at 7 steps ${formatCi(lstm7)}`}><CountUp value={lstm7.ratio} decimals={3} suffix="×" /></Stat>
            <Stat label={`TimesFM at 7 steps ${formatCi(tfm7)}`}><CountUp value={tfm7.ratio} decimals={2} suffix="×" /></Stat>
          </div>
          <p className="st-body">
            {lstm7.significantlyBetter ? 'The LSTM interval sits entirely below 1.00, so that gain is real on this test period. ' : ''}
            {tfm7.significantlyBetter ? '' : 'TimesFM looks about as good but its interval includes 1.00. '}
            {beyond ? 'There is also a gain beyond 7 steps.' : 'No model has a significant gain at 14, 30 or 60 steps.'}
            {' '}The gain is about {pct(lstm7.ratio).toFixed(0)}%. {wins.length} of the {HORIZONS.length * 3} comparisons {wins.length === 1 ? 'is' : 'are'} significant.
          </p>
        </>
      )}
      visual={<LazyRatioChart dataset={bdi} models={[MODEL.holt, MODEL.wf, MODEL.tfm]} height={320} label="Error multiple vs persistence on the Baltic Dry Index, with 95% intervals" />}
    />
  );
}

export function Chapter6({ results }) {
  const bci = D(results, 'bci');
  const tfm7 = rowAt(bci, 7, 'timesfm');
  const lstmWins = winsFor(bci, 'lstm_wf');
  return (
    <Layout id="ch6" n={6} kicker="BCI, replication" title="A second index points the same way, more weakly"
      text={(
        <>
          <p className="st-body">
            The Baltic Capesize Index repeats the experiment on {bci.nTestWindows} test windows. This time TimesFM leads at 7 steps
            ({formatRatio(tfm7.ratio, 2)}, interval {formatCi(tfm7)}), and only just: the upper end rounds to
            {' '}{tfm7.ci[1].toFixed(2)}. The LSTM {lstmWins.length === 0 ? 'is never significantly better' : 'has a significant gain'}.
          </p>
          <p className="st-body">
            The index was negative from late January to mid May 2020, so this series uses point changes instead of
            percentages and no MAPE is shown. Both indices say the same thing: a small short-horizon edge, nothing long-range.
          </p>
        </>
      )}
      visual={<LazyRatioChart dataset={bci} models={[MODEL.holt, MODEL.wf, MODEL.tfm]} height={320} label="Error multiple vs persistence on the Baltic Capesize Index, with 95% intervals" />}
    />
  );
}

export function Chapter7({ results }) {
  const bdi = D(results, 'bdi');
  const bci = D(results, 'bci');
  const c = (d, h) => rowAt(d, h, 'timesfm');
  return (
    <Layout id="ch7" n={7} kicker="What did not help" title="Calibration and macro inputs"
      text={(
        <>
          <p className="st-body">
            <strong>Calibration.</strong> We rescaled TimesFM&rsquo;s P10 to P90 range using windows from before the test period. On the
            indices the raw range already covered more than 80% ({c(bdi, 7).coverage.toFixed(0)}% on BDI at 7 steps), so calibration
            widened it and overshot: {c(bdi, 60).coverage.toFixed(0)}% became {c(bdi, 60).coverageCalibrated.toFixed(0)}% at 60 steps on BDI,
            and {c(bci, 60).coverage.toFixed(0)}% became {c(bci, 60).coverageCalibrated.toFixed(0)}% on BCI. Volatility changes between the
            calibration and test periods, and one global scale cannot follow it.
          </p>
          <p className="st-body">
            <strong>Macro inputs.</strong> Brent and USD/INR were tested as extra LSTM inputs. Walk-forward selection rejected them
            (no macro variant beat persistence), so the final model uses {bdi.macro?.inputs === 'bdi_only' ? 'BDI history only' : 'the macro inputs'}.
          </p>
        </>
      )}
      visual={<LazyCoverageChart datasets={[bdi, bci]} height={320} label="TimesFM P10 to P90 coverage before and after calibration" />}
    />
  );
}

export function Chapter8({ results }) {
  const n = countIntervalComparisons(results.datasets);
  return (
    <Layout id="ch8" n={8} kicker="Where this leaves us" title="A small edge on assessed indices, none elsewhere"
      text={(
        <>
          <p className="st-body">
            Short-horizon gains of a few percent appear on the two assessed indices. There is no gain on the traded ETF,
            and on the simulated series only margins we cannot separate from noise. No model is reliably best: the LSTM and TimesFM trade places across datasets and horizons.
          </p>
          <p className="st-body">
            About {n} comparisons carry a bootstrap interval, and none were corrected for multiple testing, so a single
            significant result should be read as a lead, not a finding.
          </p>
          <h3 className="st-h3">Next</h3>
          <ul className="st-list">
            <li>Vessel-class indices as targets</li>
            <li>Rolling calibration of the ranges</li>
            <li>Walk-forward evaluation for every model</li>
            <li>Route-level freight data</li>
          </ul>
        </>
      )}
      visual={(
        <Reveal className="st-board">
          <table className="st-mini-table">
            <thead><tr><th scope="col">Dataset</th><th scope="col">Significant gains</th></tr></thead>
            <tbody>
              {Object.values(results.datasets).map((d) => {
                const wins = significantWins(d);
                return (
                  <tr key={d.id}>
                    <th scope="row">{d.label}</th>
                    <td>{d.hasCi ? (wins.length ? wins.map((w) => `${w.row.label}, ${w.horizon} steps`).join('; ') : 'none') : 'not tested'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Reveal>
      )}
    />
  );
}
