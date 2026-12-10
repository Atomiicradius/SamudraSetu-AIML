import { useState } from 'react';
import { DATASET_ORDER } from '../data/loadResults.js';
import HoloCard, { HoloGrid } from './HoloCard.jsx';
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
      <p className="st-body">Persistence means &ldquo;tomorrow equals today&rdquo; and sits at 1.00&times; (dashed). A line below it is a model with a smaller average error.</p>
      <HoloGrid cols={3} className="holo-compact">
        <HoloCard title="Pick a dataset" lead="Four series.">Each has its own models and horizons.</HoloCard>
        <HoloCard title="Hover and click" lead="Isolate a model.">Hover a line to focus it; click the legend to hide models.</HoloCard>
        <HoloCard variant="note" title="Log axis" lead="Keeps the leaky LSTM readable.">The first model is several times worse than the rest.</HoloCard>
      </HoloGrid>
      <div className="st-chips" role="group" aria-label="Dataset">
        {DATASET_ORDER.map((d) => (
          <button key={d} type="button" className={`st-chip${d === id ? ' is-on' : ''}`} aria-pressed={d === id} onClick={() => setId(d)}>
            {results.datasets[d].label}
          </button>
        ))}
      </div>
      <div className="st-panel">
        <LazyRatioChart key={id} dataset={dataset} models={modelsFor(dataset)} height={360}
          label={`MAE as a multiple of persistence for ${dataset.label}, by horizon`} />
      </div>
      <p className="st-note">{dataset.note}</p>
    </section>
  );
}
