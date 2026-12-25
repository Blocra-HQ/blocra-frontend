import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import './lib/chartDefaults'
import { installCsrfFetch } from './lib/csrf'
import { captureAttribution } from './lib/attribution'

installCsrfFetch()
captureAttribution()

// After a deploy, an open tab still asks for the old build's page files, which
// no longer exist. Reload once to pick up the new build instead of crashing.
window.addEventListener("vite:preloadError", (event) => {
  const key = "blocra:reloaded-for-deploy";
  if (sessionStorage.getItem(key) === location.pathname) return;
  sessionStorage.setItem(key, location.pathname);
  event.preventDefault();
  location.reload();
});

createRoot(document.getElementById("root")!).render(<App />);
