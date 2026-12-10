import { jumpTo } from './Shell.jsx';

export default function Hero() {
  return (
    <section id="top" className="st-hero" aria-labelledby="hero-h">
      <div className="st-hero-copy">
        <p className="st-kicker">SamudraSetu</p>
        <h1 id="hero-h">LSTM and TimesFM vs. persistence, tested honestly</h1>
        <p className="st-lede">
          A working app that compares an LSTM and TimesFM against persistence and Holt baselines at 7, 14, 30 and 60
          steps, with calibrated P10 to P90 ranges and a leakage-safe evaluation. The question is simple: does either
          model forecast freight better than just repeating the last value?
        </p>
        <div className="st-cta-row">
          <button type="button" className="st-btn st-btn-primary" onClick={() => jumpTo('journey')}>Follow the story</button>
          <button type="button" className="st-btn" onClick={() => jumpTo('explorer')}>Open the explorer</button>
        </div>
      </div>
      {/* Globe (Task 7) is mounted here. */}
      <div id="hero-visual" className="st-hero-visual" aria-hidden="true" />
    </section>
  );
}
