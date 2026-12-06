import { useRef, useState } from 'react';
import { Scene } from './scene/Scene';
import { Toolbar } from './ui/Toolbar';
import { Inspector } from './ui/Inspector';
import { useShortcuts } from './ui/useShortcuts';
import { HelpOverlay } from './ui/HelpOverlay';
import { useStore } from './store';
import { downloadPlanFile, downloadPlanSvg, parsePlanFile, sanitizeBaseName } from './fileTransfer';

/**
 * V1: no server persistence — the plan lives in the browser and travels as a
 * .raumplan.json file (see docs/adr/0001-v1-ohne-server-persistenz.md).
 * The FastAPI backend stays in the repo for V2 (project management).
 */
export default function App() {
  useShortcuts();
  const getPlan = useStore((s) => s.getPlan);
  const loadPlan = useStore((s) => s.loadPlan);
  const clearAll = useStore((s) => s.clearAll);
  const [planName, setPlanName] = useState('Mein Plan');
  const [status, setStatus] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const importFile = (f: File) => {
    f.text()
      .then((text) => {
        const plan = parsePlanFile(text);
        setPlanName(sanitizeBaseName(f.name));
        loadPlan(plan);
        setStatus(`Geladen: ${f.name}`);
      })
      .catch((e) => setStatus(`⚠ ${e instanceof Error ? e.message : 'Datei konnte nicht gelesen werden'}`));
  };

  const exportFile = () => {
    downloadPlanFile(getPlan(), planName);
    setStatus(`Als Datei gespeichert: ${sanitizeBaseName(planName)}.raumplan.json`);
  };

  const exportSvg = () => {
    downloadPlanSvg(getPlan(), planName);
    setStatus(`Grundriss als SVG gespeichert: ${sanitizeBaseName(planName)}.grundriss.svg`);
  };

  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f) importFile(f);
      }}
    >
      <header className="topbar">
        <h1>🏠 Raumplaner</h1>
        <div className="project-controls">
          <input
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
            title="Name des Plans (wird für Datei-Export verwendet)"
          />
          <button className="tool-btn" onClick={exportFile} title="Plan als .raumplan.json herunterladen">
            ⬇ Datei speichern
          </button>
          <button className="tool-btn" onClick={() => fileRef.current?.click()} title="Plan aus .raumplan.json laden (oder Datei hierher ziehen)">
            📂 Datei öffnen
          </button>
          <button className="tool-btn" onClick={exportSvg} title="Grundriss (Draufsicht) als SVG herunterladen">
            🖼 Grundriss-SVG
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.raumplan.json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importFile(f);
              e.target.value = '';
            }}
          />
          <button
            className="tool-btn danger"
            onClick={() => { if (confirm('Alles löschen?')) clearAll(); }}
          >
            🗑 Alles löschen
          </button>
        </div>
        <div className="status">{status}</div>
        <nav className="legal-links" aria-label="Rechtliches">
          <a href="impressum.html">Impressum</a>
          <a href="datenschutz.html">Datenschutz</a>
        </nav>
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