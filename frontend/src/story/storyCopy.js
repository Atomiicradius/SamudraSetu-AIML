import { countIntervalComparisons, formatCi, formatRatio, significantWins } from '../data/loadResults.js';
import { biasShareRange, ratioRange, rowAt } from './storyMath.js';

// The five chapters. Every number in the text is computed here from the
// results files (and story_facts.json for the two facts that are not in them).
export function chapterCopy(results, facts) {
  const { simulated: sim, bdry, bdi, bci } = results.datasets;
  const f = facts.first_model;
  const leaky = ratioRange(sim, 'lstm_leaky');
  const share = biasShareRange(facts);
  const v3 = ratioRange(bdry, 'lstm_v3');
  const lstm7 = rowAt(bdi, 7, 'lstm_wf');
  const tfm7 = rowAt(bdi, 7, 'timesfm');
  const winsBdi = significantWins(bdi);
  const lastWin = winsBdi.length ? Math.max(...winsBdi.map((w) => w.horizon)) : null;
  const bciTfm7 = rowAt(bci, 7, 'timesfm');
  const bciLstmWins = significantWins(bci).filter((w) => w.row.id === 'lstm_wf');
  const t60 = rowAt(bdi, 60, 'timesfm');
  const n = countIntervalComparisons(results.datasets);

  return [
    {
      id: 'c1', n: 1, tint: 'red', kicker: 'Chapter 1', title: 'Too good to be true',
      caption: 'First LSTM on the simulated series: error as a multiple of persistence',
      paras: [
        `The first LSTM predicted a ${f.pct_change.toFixed(1)}% rise, from ${f.current_rate.toFixed(2)} to ${f.p50_forecast.toFixed(2)} ${f.unit}, and the app said \u201c${f.decision}\u201d.`,
        `It had leaked: ${f.leaks.join('; ')}.`,
        `Scored fairly, it was ${leaky.min.toFixed(1)}\u00d7 to ${leaky.max.toFixed(1)}\u00d7 worse than repeating the last value.`,
      ],
    },
    {
      id: 'c2', n: 2, tint: 'slate', kicker: 'Chapter 2', title: 'Fixing it, and the wall we hit',
      caption: 'Leakage-safe models: simulated control first, then the BDRY ETF',
      paras: [
        'We rebuilt the LSTM with a chronological split, a train-only scaler and a separate validation block, and ran TimesFM zero-shot.',
        'On the simulated control and on BDRY, persistence still wins. A random walk cannot be beaten on average.',
        `On BDRY, ${share.min.toFixed(0)} to ${share.max.toFixed(0)} percent of LSTM v2\u2019s test error was bias, a wrong call on direction. LSTM v3 adds an L1 loss and a shrinkage factor, chosen on validation only, and is still ${formatRatio(v3.min, 1)} to ${formatRatio(v3.max, 1)} persistence.`,
      ],
    },
    {
      id: 'c3', n: 3, tint: 'lime', kicker: 'Chapter 3', title: 'The first real edge: BDI',
      caption: 'Baltic Dry Index: error vs persistence with 95% intervals',
      paras: [
        'The Baltic Dry Index is an assessed index, and it has momentum.',
        `At 7 steps the LSTM is ${formatRatio(lstm7.ratio, 2)} persistence${lstm7.significantlyBetter ? `, with the whole interval ${formatCi(lstm7)} below 1.00` : ''}. TimesFM is ${formatRatio(tfm7.ratio, 2)}${tfm7.significantlyBetter ? '' : ', but its interval includes 1.00'}.`,
        lastWin == null
          ? 'No model has a significant gain at any horizon.'
          : lastWin === 7 ? 'Nothing is significant beyond 7 steps.' : `Nothing is significant beyond ${lastWin} steps.`,
      ],
    },
    {
      id: 'c4', n: 4, tint: 'lime', kicker: 'Chapter 4', title: 'Does it hold? BCI',
      caption: 'BDI and BCI side by side: drag the horizon to compare',
      paras: [
        `The Baltic Capesize Index points the same way. TimesFM is ${formatRatio(bciTfm7.ratio, 2)} at 7 steps, interval ${formatCi(bciTfm7)}, and the LSTM ${bciLstmWins.length === 0 ? 'is never significantly better' : 'has a significant gain'}.`,
        'Drag the horizon marker: the same step is highlighted on both indices.',
      ],
    },
    {
      id: 'c5', n: 5, tint: 'slate', kicker: 'Chapter 5', title: 'What didn\u2019t help, and the verdict',
      caption: 'Error vs persistence, every dataset and horizon (green below 1.00, red above)',
      paras: [
        `Calibration widened TimesFM\u2019s ranges but overshot: BDI at 60 steps went from ${t60.coverage.toFixed(0)}% to ${t60.coverageCalibrated.toFixed(0)}% coverage against an 80% target.`,
        'Brent and USD/INR were tested as LSTM inputs, and walk-forward selection rejected them.',
        `Verdict: a small short-horizon edge on assessed indices, none on traded or simulated series, no model reliably best. About ${n} comparisons carry an interval, uncorrected for multiple testing.`,
      ],
    },
  ];
}
