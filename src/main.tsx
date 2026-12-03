import { StrictMode, startTransition } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
import './styles/index.css';
import { App } from './App';
import { preloadRoute } from './router';
import { applyCachedCatalog } from './state/catalog';
import { registerServiceWorker } from './offline/register';

// The last catalogue this device saw (works offline), before anything renders.
applyCachedCatalog();
registerServiceWorker();

// Fetch this URL's page chunk now, in parallel with the rest of start-up.
preloadRoute(window.location.pathname);

// Rendered as a transition so React time-slices the first render into small tasks:
// the page stays responsive while it builds on slow phones (lower Total Blocking Time).
const root = createRoot(document.getElementById('root')!);
startTransition(() => {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
