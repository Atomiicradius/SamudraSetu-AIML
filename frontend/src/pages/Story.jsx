import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

import { HORIZONS, formatRatio } from '../data/loadResults.js';
import DataGate from '../story/DataGate.jsx';
import { ease, horizonReadout } from '../story/chart/buildStoryOption.js';
import SplitTimeline from '../story/chart/SplitTimeline.jsx';
import { useReducedMotion } from '../story/motion.js';
import { chapterCopy } from '../story/storyCopy.js';

gsap.registerPlugin(useGSAP, ScrollTrigger);

// The chart (and with it ECharts) is its own chunk.
const StoryChart = lazy(() => import('../story/chart/StoryChart.jsx'));

// Sentence-by-sentence split so each sentence can slide in on its own line.
export const splitLines = (text) => text.split(/(?<=[.!?\u201d])\s+/).filter(Boolean);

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

const HEAT_KEY = [
  ['#C6F432', 'below 1.00'], ['#334155', 'within 2% of 1.00'], ['#F87171', 'above 1.00'],
];

function StoryBody({ results, facts }) {
  const copy = useMemo(() => chapterCopy(results, facts), [results, facts]);
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const [horizon, setHorizon] = useState(7);
  const rootRef = useRef(null);
  const stepRefs = useRef([]);
  const bannerRef = useRef(null);
  const chartRef = useRef(null);
  const timelineRef = useRef(null);
  const live = useRef({ chapter: 0, p: 0, horizon: 7 });
  const firstBanner = useRef(true);

  const push = useCallback((force = false) => {
    const s = live.current;
    chartRef.current?.update({ chapter: s.chapter, p: s.p, horizon: s.horizon }, force);
    const el = timelineRef.current;
    if (el) {
      const fit = s.chapter === 0 ? (reduced ? 1 : ease(s.p / 0.4)) : 1;
      el.style.setProperty('--fit', String(fit));
      el.dataset.leak = fit > 0.05 ? 'true' : 'false';
    }
  }, [reduced]);

  // One ScrollTrigger per text step: it picks the chapter and scrubs its progress.
  useGSAP(
    () => {
      stepRefs.current.forEach((el, i) => {
        if (!el) return;
        ScrollTrigger.create({
          trigger: el, start: 'top 50%', end: 'bottom 50%',
          onToggle: (self) => {
            if (!self.isActive) return;
            live.current.chapter = i;
            live.current.p = self.progress;
            setActive(i);
            push(true);
          },
          onUpdate: (self) => {
            if (live.current.chapter !== i) return;
            live.current.p = self.progress;
            push(false);
          },
        });
      });
    },
    { scope: rootRef, dependencies: [push] },
  );

  // Keep the chart's horizon in step with the scrubber.
  useEffect(() => { live.current.horizon = horizon; push(false); }, [horizon, push]);

  // Chapter moment: big outlined number and title wiped across the screen, and
  // the sentences of the new chapter staggered in.
  useEffect(() => {
    if (reduced) return undefined;
    const tl = gsap.timeline();
    const lines = stepRefs.current[active]?.querySelectorAll('.sb-line');
    if (lines?.length) tl.fromTo(lines, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.14, ease: 'power2.out', clearProps: 'transform,opacity' }, 0.15);
    if (firstBanner.current) { firstBanner.current = false; return () => tl.kill(); }
    const b = bannerRef.current;
    if (b) {
      tl.set(b, { autoAlpha: 1, clipPath: 'inset(0 100% 0 0)' }, 0)
        .to(b, { clipPath: 'inset(0 0% 0 0)', duration: 0.5, ease: 'power3.inOut' }, 0)
        .to(b, { clipPath: 'inset(0 0% 0 100%)', duration: 0.5, ease: 'power3.inOut' }, 1.1)
        .set(b, { autoAlpha: 0 });
    }
    return () => { tl.kill(); if (b) gsap.set(b, { autoAlpha: 0 }); };
  }, [active, reduced]);

  const chap = copy[active];
  const readout = active === 2 || active === 3 ? horizonReadout(results, active, horizon) : [];
  const protocol = results.datasets.simulated.protocol;

  return (
    <div className="sb" ref={rootRef} data-tint={chap.tint}>
      <div className="sb-ambient" aria-hidden="true">
        <span className="sb-amb is-lime" /><span className="sb-amb is-red" /><span className="sb-amb is-slate" />
      </div>
      <div className="sb-banner" ref={bannerRef} aria-hidden="true">
        <span className="sb-banner-n">{String(chap.n).padStart(2, '0')}</span>
        <span className="sb-banner-t">{chap.title}</span>
      </div>

      <div className="sb-grid">
        <div className="sb-text">
          {copy.map((c, i) => (
            <article key={c.id} ref={(el) => { stepRefs.current[i] = el; }} className={`sb-step${i === active ? ' is-active' : ''}`} aria-labelledby={`${c.id}-h`}>
              <div className="sb-step-inner">
                <p className="st-kicker">{c.kicker}</p>
                <h2 id={`${c.id}-h`}>{c.title}</h2>
                <div className="sb-copy">
                  {c.paras.map((para) => (
                    <p key={para} className="st-body">{splitLines(para).map((s) => <span key={s} className="sb-line">{s}</span>)}</p>
                  ))}
                </div>
                {i === copy.length - 1 && (
                  <div className="st-cta-row">
                    <Link className="st-btn st-btn-primary" to="/explorer">Open the explorer</Link>
                    <Link className="st-btn" to="/method">How it was scored</Link>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>

        <div className="sb-visual">
          <div className="sb-panel">
            <p className="sb-caption" aria-live="polite">{chap.caption}{active < 4 ? <span className="sb-dash"> · dashed line: persistence, 1.00×</span> : null}</p>
            <div className={`sb-stage${active === 0 ? ' is-open' : ''}`} aria-hidden={active !== 0}>
              <SplitTimeline ref={timelineRef} protocol={protocol} />
            </div>
            <div className="sb-chart">
              <Suspense fallback={<div className="st-chart-placeholder sb-canvas" aria-hidden="true" />}>
                <StoryChart ref={chartRef} results={results} reduced={reduced} initial={live.current}
                  label="Error of each model as a multiple of persistence; the chart changes with each chapter"
                  onHoverHorizon={(h) => { if (live.current.chapter === 2 || live.current.chapter === 3) setHorizon(h); }} />
              </Suspense>
            </div>
            <div className={`sb-controls${active === 2 || active === 3 ? ' is-open' : ''}`}>
              <label className="sb-slider">
                <span>Horizon</span>
                <input type="range" min="0" max="3" step="1" value={HORIZONS.indexOf(horizon)}
                  aria-valuetext={`${horizon} steps`} onChange={(e) => setHorizon(HORIZONS[Number(e.target.value)])} />
                <output>{horizon} steps</output>
              </label>
              <ul className="sb-readout">
                {readout.map((r) => (
                  <li key={`${r.dataset}-${r.name}`}>
                    <span className="st-swatch" style={{ background: r.color }} aria-hidden="true" />
                    {active === 3 ? `${r.dataset} ` : ''}{r.name} <b className={r.sig ? 'is-better' : undefined}>{formatRatio(r.ratio, 2)}</b> {r.ci}{r.sig ? ' \u2713' : ''}
                  </li>
                ))}
              </ul>
            </div>
            <ul className={`sb-key${active === 4 ? ' is-open' : ''}`}>
              {HEAT_KEY.map(([c, t]) => <li key={t}><span className="st-swatch" style={{ background: c }} aria-hidden="true" />{t}</li>)}
              <li><span className="st-swatch is-outline" aria-hidden="true" />outlined &#10003;: whole interval below 1.00</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Story() {
  return (
    <>
      <StoryProgress />
      <DataGate>{({ results, facts }) => <StoryBody results={results} facts={facts} />}</DataGate>
    </>
  );
}
