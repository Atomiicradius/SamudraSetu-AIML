import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'

import StoryPage from './story/StoryPage.jsx'

// The old dashboard keeps its own stylesheet and is only fetched on /legacy.
const LegacyApp = lazy(() => import('./LegacyApp.jsx'))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<StoryPage />} />
        <Route
          path="/legacy"
          element={
            <Suspense fallback={<p style={{ padding: 24, fontFamily: 'sans-serif' }}>Loading the dashboard…</p>}>
              <LegacyApp />
            </Suspense>
          }
        />
        <Route path="*" element={<StoryPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
