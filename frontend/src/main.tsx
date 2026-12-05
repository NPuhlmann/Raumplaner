import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// DEV-only handle for headless interaction tests
if (import.meta.env.DEV) {
  import('./store').then(({ useStore }) => {
    (window as any).__store = useStore;
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
