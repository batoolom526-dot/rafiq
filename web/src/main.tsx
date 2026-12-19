import { StrictMode, Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { loadLocal } from './lib/store';
import './styles.css';
import './theme.css';

// one Rafiq: the old GitHub Pages copy has no accounts or friends, so it forwards to the real site
if (location.hostname.endsWith('github.io')) location.replace('https://rafiq-three-mu.vercel.app' + location.pathname.replace(/^\/rafiq(?=\/|$)/, '') + location.search + location.hash);

/** Last-resort error screen so a bug never shows a blank page. */
class Boundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) {
    return { err };
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="onb">
        <div className="onb-card stack">
          <h1>Something went wrong</h1>
          <p className="muted">Your data is safe on this device. Reload to continue.</p>
          <pre className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{String(this.state.err.message)}</pre>
          <button className="btn" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}

// lets the public homepage send returning users straight into the app
try {
  localStorage.setItem('rafiq-returning', '1');
} catch {}
loadLocal();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary>
      <App />
    </Boundary>
  </StrictMode>,
);
