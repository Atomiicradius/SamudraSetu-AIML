import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { loadLand } from '../data/landData.js';
import { useReducedMotion } from './motion.js';

// react-globe.gl (and three.js) load as their own chunk, only when the hero mounts.
const Globe = lazy(() => import('react-globe.gl'));

const LIME = '#C6F432';

// Real coal ports. The routes between them are illustrative, not shipping data.
export const PORTS = {
  newcastle: { name: 'Newcastle', lat: -32.93, lng: 151.78 },
  hayPoint: { name: 'Hay Point', lat: -21.28, lng: 149.3 },
  richardsBay: { name: 'Richards Bay', lat: -28.8, lng: 32.08 },
  balikpapan: { name: 'Balikpapan', lat: -1.27, lng: 116.83 },
  paradip: { name: 'Paradip', lat: 20.26, lng: 86.67 },
  mundra: { name: 'Mundra', lat: 22.74, lng: 69.7 },
  krishnapatnam: { name: 'Krishnapatnam', lat: 14.25, lng: 80.13 },
  qinhuangdao: { name: 'Qinhuangdao', lat: 39.92, lng: 119.62 },
  robertsBank: { name: 'Roberts Bank', lat: 49.02, lng: -123.17 },
};
export const ROUTES = [
  ['newcastle', 'paradip'], ['hayPoint', 'krishnapatnam'], ['richardsBay', 'mundra'],
  ['balikpapan', 'paradip'], ['hayPoint', 'qinhuangdao'], ['robertsBank', 'qinhuangdao'],
];

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

const coarse = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

function Fallback() {
  return <div className="st-globe-fallback" aria-hidden="true"><span /></div>;
}

export default function HeroGlobe() {
  const reduced = useReducedMotion();
  const wrap = useRef(null);
  const globe = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [land, setLand] = useState([]);
  useEffect(() => { let on = true; loadLand('50m').then((f) => on && setLand(f.features ?? [f])).catch(() => {}); return () => { on = false; }; }, []);
  const [ok] = useState(webglAvailable);
  const touch = useMemo(coarse, []);

  const points = useMemo(() => Object.values(PORTS), []);
  const allArcs = useMemo(() => ROUTES.map(([a, b]) => ({ startLat: PORTS[a].lat, startLng: PORTS[a].lng, endLat: PORTS[b].lat, endLng: PORTS[b].lng, label: `${PORTS[a].name} to ${PORTS[b].name} (illustrative)` })), []);

  // Arcs are drawn one by one after the globe has scaled in.
  const [arcCount, setArcCount] = useState(reduced ? ROUTES.length : 0);
  useEffect(() => {
    if (reduced) { setArcCount(ROUTES.length); return undefined; }
    const timer = setInterval(() => setArcCount((n) => (n >= ROUTES.length ? n : n + 1)), 450);
    const start = setTimeout(() => {}, 0);
    return () => { clearInterval(timer); clearTimeout(start); };
  }, [reduced]);
  const arcs = useMemo(() => allArcs.slice(0, arcCount), [allArcs, arcCount]);
  const narrow = size.w > 0 && size.w < 700;
  // The canvas is the whole hero. The globe is placed inside it with globeOffset
  // (pixels from the canvas centre): centred on narrow screens, to the right otherwise.
  const offset = useMemo(() => {
    if (size.w < 900) return [0, 0];
    const cx = Math.min(0.72 * size.w, size.w - 0.52 * size.h);
    return [Math.round(cx - size.w / 2), 0];
  }, [size.w, size.h]);

  useEffect(() => {
    if (!wrap.current || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  // Slow auto-rotate that pauses on hover; no scroll-zoom so the page still scrolls.
  const onReady = () => {
    const g = globe.current;
    if (!g) return;
    const c = g.controls();
    c.autoRotate = !reduced;
    c.autoRotateSpeed = 0.45;
    c.enableZoom = false;
    c.enablePan = false;
    const altitude = narrow ? 2.2 : 1.75;
    // arcs and the atmosphere must never reach the clipping planes
    const cam = g.camera();
    cam.far = 20000; cam.updateProjectionMatrix();
    if (reduced) { g.pointOfView({ lat: 14, lng: 85, altitude }, 0); return; }
    // entrance: scale and fade in while the globe sweeps round to India
    g.pointOfView({ lat: 14, lng: 0, altitude: altitude + 1.2 }, 0);
    g.pointOfView({ lat: 14, lng: 85, altitude }, 2600);
    gsap.to(wrap.current, { opacity: 1, duration: 1.6, ease: 'power2.out' });
  };
  // keep the framing right when the window crosses the narrow breakpoint
  useEffect(() => { globe.current?.pointOfView?.({ altitude: narrow ? 2.2 : 1.75 }, 400); }, [narrow]);
  const setRotate = (on) => { const c = globe.current?.controls?.(); if (c) c.autoRotate = on && !reduced; };

  return (
    <div className={`st-globe${touch ? ' is-static' : ''}`} ref={wrap} style={reduced || !ok ? undefined : { opacity: 0 }}
      onMouseEnter={() => setRotate(false)} onMouseLeave={() => setRotate(true)}>
      {ok && size.w > 0 ? (
        <Suspense fallback={<Fallback />}>
          <Globe ref={globe} width={size.w} height={size.h} globeOffset={offset} backgroundColor="rgba(0,0,0,0)" onGlobeReady={onReady}
            globeImageUrl={`${import.meta.env.BASE_URL}globe/earth-night.jpg`}
            showAtmosphere atmosphereColor="#3B82F6" atmosphereAltitude={0.22}
            polygonsData={land} polygonCapColor={() => 'rgba(90,140,220,0.10)'} polygonSideColor={() => 'rgba(0,0,0,0)'}
            polygonStrokeColor={() => 'rgba(125,211,252,0.55)'} polygonAltitude={0.0012} polygonsTransitionDuration={0}
            pointsData={points} pointLat="lat" pointLng="lng" pointColor={() => LIME} pointAltitude={0.012} pointRadius={0.42} pointLabel="name"
            ringsData={points} ringLat="lat" ringLng="lng" ringColor={() => (t) => `rgba(198,244,50,${1 - t})`}
            ringMaxRadius={3} ringPropagationSpeed={reduced ? 0 : 1.6} ringRepeatPeriod={reduced ? 0 : 1800}
            arcsData={arcs} arcColor={() => [LIME, 'rgba(198,244,50,0.15)']} arcStroke={0.45} arcAltitudeAutoScale={0.35}
            arcDashLength={0.45} arcDashGap={0.25} arcDashAnimateTime={reduced ? 0 : 3200} arcLabel="label" />
        </Suspense>
      ) : <Fallback />}
    </div>
  );
}
