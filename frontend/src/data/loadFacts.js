// Facts the story needs that are not in the evaluation files (see
// public/story_facts.json, each block names its source).
let cache = null;
export function loadFacts(baseUrl = import.meta.env?.BASE_URL ?? '/') {
  if (!cache) {
    cache = fetch(`${baseUrl}story_facts.json`)
      .then((r) => { if (!r.ok) throw new Error(`story_facts.json: HTTP ${r.status}`); return r.json(); })
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
}
