import { useEffect, useState } from 'react';
import { loadResults } from '../data/loadResults.js';
import { loadFacts } from '../data/loadFacts.js';

// { results, facts, error }. results is the normalised data layer output.
export function useStoryData() {
  const [state, setState] = useState({ results: null, facts: null, error: null });
  useEffect(() => {
    let active = true;
    Promise.all([loadResults(), loadFacts()])
      .then(([results, facts]) => active && setState({ results, facts, error: null }))
      .catch((error) => active && setState({ results: null, facts: null, error }));
    return () => { active = false; };
  }, []);
  return state;
}
