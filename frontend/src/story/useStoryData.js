import { useEffect, useState } from 'react';
import { loadResults } from '../data/loadResults.js';
import { loadFacts } from '../data/loadFacts.js';

// One fetch shared by every page; a failed load is retried on the next visit.
let cache = null;
const load = () => {
  if (!cache) {
    cache = Promise.all([loadResults(), loadFacts()]).catch((e) => { cache = null; throw e; });
  }
  return cache;
};

// { results, facts, error }. results is the normalised data layer output.
export function useStoryData() {
  const [state, setState] = useState({ results: null, facts: null, error: null });
  useEffect(() => {
    let active = true;
    load()
      .then(([results, facts]) => active && setState({ results, facts, error: null }))
      .catch((error) => active && setState({ results: null, facts: null, error }));
    return () => { active = false; };
  }, []);
  return state;
}
