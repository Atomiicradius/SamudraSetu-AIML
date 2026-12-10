import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'

import Layout from './story/Layout.jsx'

// Every page is its own chunk. The old dashboard keeps its own stylesheet and
// is only fetched on /legacy.
const Home = lazy(() => import('./pages/Home.jsx'))
const Story = lazy(() => import('./pages/Story.jsx'))
const ExplorerPage = lazy(() => import('./pages/ExplorerPage.jsx'))
const ForecastPage = lazy(() => import('./pages/ForecastPage.jsx'))
const MethodPage = lazy(() => import('./pages/MethodPage.jsx'))
const PlannerPage = lazy(() => import('./pages/PlannerPage.jsx'))
const LegacyApp = lazy(() => import('./LegacyApp.jsx'))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/story" element={<Story />} />
          <Route path="/explorer" element={<ExplorerPage />} />
          <Route path="/forecast" element={<ForecastPage />} />
          <Route path="/planner" element={<PlannerPage />} />
          <Route path="/method" element={<MethodPage />} />
          <Route path="*" element={<Home />} />
        </Route>
        <Route
          path="/legacy"
          element={
            <Suspense fallback={<p style={{ padding: 24, fontFamily: 'sans-serif' }}>Loading the dashboard…</p>}>
              <LegacyApp />
            </Suspense>
          }
        />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
