import { describe, it, expect } from 'vitest';
import { parsePlanFile, serializePlan, planToSvg, sanitizeBaseName } from './fileTransfer';
import type { Plan } from './types';

const sample: Plan = {
  walls: [
    { id: 'w1', a: { x: 0, z: 0 }, b: { x: 4, z: 0 }, points: [{ x: 2, z: 0.2 }], label: '4,00 m' },
    { id: 'w2', a: { x: 4, z: 0 }, b: { x: 4, z: 3 } },
  ],
  doors: [{ id: 'd1', x: 2, z: 0, rot: 0, width: 0.9, swing: 1, hinge: 'start' }],
  dimensions: [{ id: 'm1', from: { x: 0, z: -0.5 }, to: { x: 4, z: -0.5 }, offset: 0, label: '4,00 m' }],
  furniture: [
    { id: 'f1', kind: 'sofa', x: 1, z: 1, rot: 0.5, w: 2, d: 0.9, h: 0.85, label: 'Sofa' },
    { id: 'f2', kind: 'custom', x: 3, z: 2, rot: 0, w: 1, d: 1, h: 0.5, label: 'Insel', outline: [{ x: -0.5, z: -0.5 }, { x: 0.5, z: -0.5 }, { x: 0, z: 0.5 }] },
  ],
};

describe('serializePlan / parsePlanFile', () => {
  it('round-trip erhält alle Daten', () => {
    const parsed = parsePlanFile(serializePlan(sample));
    expect(parsed).toEqual(sample);
  });

  it('akzeptiert nacktes Plan-JSON (Server-Format)', () => {
    const parsed = parsePlanFile(JSON.stringify(sample));
    expect(parsed.walls).toHaveLength(2);
    expect(parsed.furniture[0].label).toBe('Sofa');
  });

  it('füllt fehlende Keys mit leeren Arrays', () => {
    const parsed = parsePlanFile(JSON.stringify({ walls: sample.walls }));
    expect(parsed.walls).toHaveLength(2);
    expect(parsed.doors).toEqual([]);
    expect(parsed.dimensions).toEqual([]);
    expect(parsed.furniture).toEqual([]);
  });

  it('wirft bei ungültigem JSON', () => {
    expect(() => parsePlanFile('kein json {')).toThrow('Keine gültige JSON-Datei');
  });

  it('wirft bei JSON ohne Plan-Daten', () => {
    expect(() => parsePlanFile('{"foo": 1}')).toThrow('keine Plan-Daten');
    expect(() => parsePlanFile('[1,2,3]')).toThrow('keinen Plan');
  });

  it('filtert kaputte Einträge, behält gültige', () => {
    const messy = {
      walls: [
        { id: 'ok', a: { x: 0, z: 0 }, b: { x: 1, z: 0 } },
        { id: 'bad' }, // kein a/b
        'quatsch',
      ],
      doors: [{ id: 'd', x: 1, z: 1, rot: 0, width: 0.9, swing: 5, hinge: 'egal' }],
    };
    const parsed = parsePlanFile(JSON.stringify(messy));
    expect(parsed.walls).toHaveLength(1);
    expect(parsed.doors[0].swing).toBe(1); // ungültiger swing -> Default
    expect(parsed.doors[0].hinge).toBe('start'); // ungültiges hinge -> Default
  });
});

describe('planToSvg', () => {
  it('erzeugt ein SVG mit allen Elementen', () => {
    const svg = planToSvg(sample);
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
    expect(svg).toContain('<polyline'); // Wände
    expect(svg).toContain('<polygon'); // Möbel
    expect(svg).toContain('Sofa');
    expect(svg).toContain('<path'); // Türbogen
  });

  it('funktioniert mit leerem Plan', () => {
    const svg = planToSvg({ walls: [], doors: [], dimensions: [], furniture: [] });
    expect(svg).toContain('<svg');
  });
});

describe('sanitizeBaseName', () => {
  it('entfernt Dateiendung und Sonderzeichen', () => {
    expect(sanitizeBaseName('Wohnzimmer.raumplan.json')).toBe('Wohnzimmer');
    expect(sanitizeBaseName('mein plan!.json')).toBe('mein_plan_');
    expect(sanitizeBaseName('')).toBe('raumplan');
  });
});
