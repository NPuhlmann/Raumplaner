import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// DEV-only handle for headless interaction tests
if (import.meta.env.DEV) {
  import('./store').then(({ useStore }) => {
    (window as any).__store = useStore;
  });
}

const container = document.getElementById('root')!;

// StrictMode is intentionally NOT used here: @react-three/drei <Html> mounts
// nested React roots per label, and StrictMode's double-effect simulation
// races with that (removeChild errors / leaked label wrappers). The R3F
// Canvas manages its own reconciler and works fine without StrictMode.
createRoot(container).render(<App />);
