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

createRoot(document.getElementById("root")!).render(<App />);
