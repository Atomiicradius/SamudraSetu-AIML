import { useState } from 'react';
import { DATASET_ORDER } from '../data/loadResults.js';
import { LazyRatioChart } from './LazyChart.jsx';

// ids that get a line, in draw order; persistence is the dashed 1.00x reference.
function modelsFor(dataset) {
  return Object.values(dataset.horizons[7].models)
    .filter((m) => m.id !== 'persistence' && m.id !== 'drift')
    .map((m) => ({ id: m.id, label: m.label, family: m.family }));
}

export default function JourneyPanel({ results }) {
  const [id, setId] = useState('bdi');
  const dataset = results.datasets[id];
  return (
    <section id="journey" className="st-section st-journey" aria-labelledby="journey-h">
      <p className="st-kicker">The whole journey</p>
      <h2 id="journey-h">Every model, as a multiple of persistence</h2>
      <p className="st-body">
        Persistence means &ldquo;tomorrow equals today&rdquo; and sits at 1.00&times; (dashed). A line below it is a model
        that made a smaller average error. Pick a dataset to see its models, hover a line to isolate one model, and click the legend to hide models; the log axis keeps the first, leaky LSTM readable next to the rest.
      </p>
      <div className="st-chips" role="group" aria-label="Dataset">
        {DATASET_ORDER.map((d) => (
          <button key={d} type="button" className={`st-chip${d === id ? ' is-on' : ''}`} aria-pressed={d === id} onClick={() => setId(d)}>
            {results.datasets[d].label}
          </button>
        ))}
      </div>
      <div className="st-panel">
        <LazyRatioChart morph dataset={dataset} models={modelsFor(dataset)} height={360}
          label={`MAE as a multiple of persistence for ${dataset.label}, by horizon`} />
      </div>
      <p className="st-note">{dataset.note}</p>
    </section>
  );
}
