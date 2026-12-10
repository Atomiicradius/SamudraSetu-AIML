import { Link } from 'react-router-dom';
import { formatRatio } from '../data/loadResults.js';
import CountUp from '../story/CountUp.jsx';
import DataGate from '../story/DataGate.jsx';
import Hero from '../story/Hero.jsx';
import JourneyPanel from '../story/Journey.jsx';
import Reveal from '../story/Reveal.jsx';
import { headlineStats } from '../story/storyMath.js';

function Stat({ label, children }) {
  return (
    <div className="st-stat">
      <div className="st-stat-value">{children}</div>
      <div className="st-stat-label">{label}</div>
    </div>
  );
}

const CARDS = [
  { to: '/story', title: 'Story', text: 'Five chapters from a leaky first model to an honest verdict.' },
  { to: '/explorer', title: 'Explorer', text: 'Every model, dataset and horizon, with intervals.' },
  { to: '/forecast', title: 'Forecast', text: 'A precomputed Baltic Dry Index forecast cone.' },
  { to: '/method', title: 'Method', text: 'What is real, what is simulated, and how it was scored.' },
];

function Headline({ results }) {
  const s = headlineStats(results);
  return (
    <section className="st-section st-headline" aria-label="Headline numbers">
      <Reveal className="st-stats">
        <Stat label="worst error multiple of the first, leaky LSTM vs persistence on the simulated series">
          <CountUp value={s.leakyWorst} decimals={1} suffix="×" />
        </Stat>
        {s.best && (
          <Stat label={`best interval-backed ratio: ${s.best.row.label} on ${s.best.dataset.shortLabel}, ${s.best.horizon} steps`}>
            <CountUp value={s.best.row.ratio} decimals={2} suffix="×" />
          </Stat>
        )}
        <Stat label={`of ${s.comparisons} comparisons with an interval stayed entirely below persistence`}>
          <CountUp value={s.wins} decimals={0} />
        </Stat>
      </Reveal>
      <p className="st-note">A ratio below 1.00× means a smaller average error than repeating the last value.
        {s.best && ` Best case here: ${formatRatio(s.best.row.ratio, 2)}.`}</p>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <DataGate>
        {({ results }) => (
          <>
            <Headline results={results} />
            <JourneyPanel results={results} />
          </>
        )}
      </DataGate>
      <section className="st-section" aria-label="Explore the project">
        <div className="st-cards">
          {CARDS.map((c) => (
            <Link key={c.to} to={c.to} className="st-card">
              <span className="st-card-title">{c.title}</span>
              <span className="st-card-text">{c.text}</span>
              <span className="st-card-arrow" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
