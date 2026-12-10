// Wrapper that keeps the original dashboard and its light-theme stylesheet out
// of the main bundle. Reached only through the /legacy route.
import './index.css';
import App from './App.jsx';

export default function LegacyApp() {
  return (
    <>
      <App />
      <p style={{ textAlign: 'center', padding: '16px 0 28px', fontSize: 13 }}>
        {/* Plain link on purpose: a full page load drops this stylesheet again. */}
        <a href="/" style={{ color: '#64748B' }}>Back to the model story</a>
      </p>
    </>
  );
}
