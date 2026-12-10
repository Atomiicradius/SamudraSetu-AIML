import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from './motion.js';

// react-globe.gl (and three.js) load as their own chunk, only when the hero mounts.
const Globe = lazy(() => import('react-globe.gl'));

const LIME = '#C6F432';

// Real coal ports. The routes between them are illustrative, not shipping data.
const PORTS = {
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
const ROUTES = [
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
  const [ok] = useState(webglAvailable);
  const touch = useMemo(coarse, []);

  const points = useMemo(() => Object.values(PORTS), []);
  const arcs = useMemo(() => ROUTES.map(([a, b]) => ({ startLat: PORTS[a].lat, startLng: PORTS[a].lng, endLat: PORTS[b].lat, endLng: PORTS[b].lng, label: `${PORTS[a].name} to ${PORTS[b].name} (illustrative)` })), []);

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
    g.pointOfView({ lat: 14, lng: 85, altitude: 2.3 }, 0);
  };
  const setRotate = (on) => { const c = globe.current?.controls?.(); if (c) c.autoRotate = on && !reduced; };

  return (
    <div className={`st-globe${touch ? ' is-static' : ''}`} ref={wrap}
      onMouseEnter={() => setRotate(false)} onMouseLeave={() => setRotate(true)}>
      {ok && size.w > 0 ? (
        <Suspense fallback={<Fallback />}>
          <Globe ref={globe} width={size.w} height={size.h} backgroundColor="rgba(0,0,0,0)" onGlobeReady={onReady}
            globeImageUrl={`${import.meta.env.BASE_URL}globe/earth-night.jpg`}
            showAtmosphere atmosphereColor="#3B82F6" atmosphereAltitude={0.22}
            pointsData={points} pointLat="lat" pointLng="lng" pointColor={() => LIME} pointAltitude={0.012} pointRadius={0.42} pointLabel="name"
            ringsData={points} ringLat="lat" ringLng="lng" ringColor={() => (t) => `rgba(198,244,50,${1 - t})`}
            ringMaxRadius={3} ringPropagationSpeed={reduced ? 0 : 1.6} ringRepeatPeriod={reduced ? 0 : 1800}
            arcsData={arcs} arcColor={() => [LIME, 'rgba(198,244,50,0.15)']} arcStroke={0.45} arcAltitudeAutoScale={0.45}
            arcDashLength={0.45} arcDashGap={0.25} arcDashAnimateTime={reduced ? 0 : 3200} arcLabel="label" />
        </Suspense>
      ) : <Fallback />}
      <span className="st-globe-note">Illustrative coal routes between real ports</span>
    </div>
  );
}
