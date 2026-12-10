import { useEffect, useRef } from 'react';
import DataGate from '../story/DataGate.jsx';
import { Chapter1, Chapter2, Chapter3, Chapter4, Chapter5, Chapter6, Chapter7, Chapter8 } from '../story/Chapters.jsx';

// Thin scroll-progress bar: the only navigation aid the story page adds.
function StoryProgress() {
  const bar = useRef(null);
  useEffect(() => {
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (bar.current) bar.current.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, []);
  return <div className="st-progress" aria-hidden="true"><div className="st-progress-bar" ref={bar} /></div>;
}

export default function Story() {
  return (
    <>
      <StoryProgress />
      <DataGate>
        {({ results, facts }) => (
          <>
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
      </DataGate>
    </>
  );
}
