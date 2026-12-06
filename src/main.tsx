import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import './lib/chartDefaults'

createRoot(document.getElementById("root")!).render(<App />);
