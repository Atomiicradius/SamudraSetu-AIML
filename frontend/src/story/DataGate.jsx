import { useStoryData } from './useStoryData.js';

// Loads the evaluation files and renders children({ results, facts }) once ready.
export default function DataGate({ children }) {
  const { results, facts, error } = useStoryData();
  if (error) {
    return (
      <section className="st-section" role="alert">
        <h2>Results could not be loaded</h2>
        <p className="st-body">The evaluation files are missing or malformed ({error.message}).</p>
      </section>
    );
  }
  if (!results || !facts) return <section className="st-section"><p className="st-body" role="status">Loading results…</p></section>;
  return children({ results, facts });
}
