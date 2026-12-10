import Hero from './Hero.jsx';
import Journey from './Journey.jsx';
import { Chapter1, Chapter2, Chapter3, Chapter4, Chapter5, Chapter6, Chapter7, Chapter8 } from './Chapters.jsx';
import { Shell } from './Shell.jsx';
import { SECTIONS } from './sections.js';
import { useStoryData } from './useStoryData.js';
import '../styles/story.css';

const LATER = ['explorer', 'method', 'live', 'limits'];

export default function StoryPage() {
  const { results, facts, error } = useStoryData();
  return (
    <Shell>
      <Hero />
      {error && (
        <section className="st-section" role="alert">
          <h2>Results could not be loaded</h2>
          <p className="st-body">The evaluation files are missing or malformed ({error.message}).</p>
        </section>
      )}
      {!results && !error && <section className="st-section" role="status"><p className="st-body">Loading results…</p></section>}
      {results && facts && (
        <>
          <Journey results={results} />
          <Chapter1 results={results} facts={facts} />
          <Chapter2 results={results} facts={facts} />
          <Chapter3 results={results} facts={facts} />
          <Chapter4 results={results} facts={facts} />
          <Chapter5 results={results} facts={facts} />
          <Chapter6 results={results} facts={facts} />
          <Chapter7 results={results} facts={facts} />
          <Chapter8 results={results} facts={facts} />
        </>
      )}
      {SECTIONS.filter((s) => LATER.includes(s.id)).map((s) => (
        <section key={s.id} id={s.id} className="st-section" aria-labelledby={`${s.id}-h`}>
          <h2 id={`${s.id}-h`}>{s.title}</h2>
        </section>
      ))}
    </Shell>
  );
}
