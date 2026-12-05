import { useEffect, useRef, useState } from 'react';
import { Scene } from './scene/Scene';
import { Toolbar } from './ui/Toolbar';
import { Inspector } from './ui/Inspector';
import { useShortcuts } from './ui/useShortcuts';
import { HelpOverlay } from './ui/HelpOverlay';
import { useStore } from './store';

const API = 'http://127.0.0.1:8000/api';

export default function App() {
  useShortcuts();
  const loadPlan = useStore((s) => s.loadPlan);
  const getPlan = useStore((s) => s.getPlan);
  const clearAll = useStore((s) => s.clearAll);
  const [project, setProject] = useState('raum1');
  const [status, setStatus] = useState('');
  const dirty = useRef(false);

  // load plan on mount / project change
  useEffect(() => {
    fetch(`${API}/plans/${project}`)
      .then((r) => r.json())
      .then((p) => { loadPlan(p); dirty.current = false; setStatus(`Geladen: ${project}`); })
      .catch(() => setStatus('⚠ Backend nicht erreichbar (nur lokaler Modus)'));
  }, [project, loadPlan]);

  // mark dirty only on real plan changes (ignore hover/selection churn)
  useEffect(() => {
    let prev = JSON.stringify(getPlan());
    const unsub = useStore.subscribe(() => {
      const now = JSON.stringify(getPlan());
      if (now !== prev) {
        prev = now;
        dirty.current = true;
      }
    });
    return unsub;
  }, [getPlan]);

  // autosave every 10 s if dirty
  useEffect(() => {
    const t = setInterval(() => {
      if (!dirty.current) return;
      fetch(`${API}/plans/${project}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(getPlan()),
      })
        .then(() => { dirty.current = false; setStatus(`Gespeichert: ${project} (${new Date().toLocaleTimeString()})`); })
        .catch(() => setStatus('⚠ Speichern fehlgeschlagen'));
    }, 10000);
    return () => clearInterval(t);
  }, [project, getPlan]);

  const saveNow = () => {
    fetch(`${API}/plans/${project}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(getPlan()),
    })
      .then(() => { dirty.current = false; setStatus(`Gespeichert: ${project}`); })
      .catch(() => setStatus('⚠ Speichern fehlgeschlagen'));
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1>🏠 Raumplaner</h1>
        <div className="project-controls">
          <input
            value={project}
            onChange={(e) => setProject(e.target.value.replace(/[^\w\-.]/g, ''))}
            title="Projektname"
          />
          <button className="tool-btn" onClick={saveNow}>💾 Speichern</button>
          <button
            className="tool-btn danger"
            onClick={() => { if (confirm('Alles löschen?')) clearAll(); }}
          >
            🗑 Alles löschen
          </button>
        </div>
        <div className="status">{status}</div>
      </header>
      <div className="main">
        <div className="viewport" id="viewport">
          <Scene />
          <Inspector />
          <HelpOverlay />
        </div>
        <Toolbar />
      </div>
    </div>
  );
}