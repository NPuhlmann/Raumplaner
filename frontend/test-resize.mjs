// Smoke test: Eck-Handle-Resizing (Issue #4). Dev server muss laufen (5173).
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1280, height: 800 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
await page.goto(process.env.BASE ?? 'http://localhost:5173', { waitUntil: 'networkidle2' });
await page.waitForSelector('canvas');
await new Promise((r) => setTimeout(r, 2000));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const F = () => page.evaluate(() => {
  const s = window.__store.getState();
  const f = s.furniture[0];
  return { x: f.x, z: f.z, w: f.w, d: f.d, rot: f.rot, sel: s.selectedIds };
});

// R1: Eck-Handle ziehen skaliert, Anchor fix
await page.evaluate(() => {
  const s = window.__store.getState();
  s.clearAll();
  s.addFurniture({ kind: 'tisch', x: 0, z: 0, rot: 0, w: 2, d: 1, h: 0.75, label: 'Tisch' });
});
await sleep(400);
// Eck 2 (lokal (+1,+0.5)) liegt world bei (1,0.5); Anker Eck 0 bei (-1,-0.5)
const before = await F();
let p = await page.evaluate(() => window.__worldToScreen(1, 0.5, 0.87));
await page.mouse.move(p.x, p.y); await sleep(100);
await page.mouse.down(); await sleep(100);
await page.mouse.move(p.x + 100, p.y + 60, { steps: 10 }); await sleep(150);
await page.mouse.up(); await sleep(250);
let after = await F();
const grew = after.w > before.w + 0.3 && after.d > before.d + 0.15;
// Anker world: center + R(rot) * (-w/2, -d/2)
const anchorAfter = { x: after.x - after.w / 2, z: after.z - after.d / 2 };
const anchorFixed = Math.abs(anchorAfter.x - -1) < 0.15 && Math.abs(anchorAfter.z - -0.5) < 0.15;
console.log('R1 corner drag scales, anchor fixed:', grew && anchorFixed ? 'PASS' : 'FAIL', JSON.stringify({ before, after, anchorAfter }));

// R2: Shift WHILE drag skaliert proportional (2:1 bleibt)
await page.evaluate(() => {
  const s = window.__store.getState();
  s.clearAll();
  s.addFurniture({ kind: 'tisch', x: 0, z: 0, rot: 0, w: 2, d: 1, h: 0.75, label: 'Tisch' });
});
await sleep(400);
p = await page.evaluate(() => window.__worldToScreen(1, 0.5, 0.87));
await page.mouse.move(p.x, p.y); await sleep(100);
await page.mouse.down(); await sleep(100);
await page.keyboard.down('Shift');
await page.mouse.move(p.x + 100, p.y + 40, { steps: 10 }); await sleep(150);
await page.mouse.up();
await page.keyboard.up('Shift');
await sleep(250);
after = await F();
const proportional = Math.abs(after.w / after.d - 2) < 0.05;
console.log('R2 shift-proportional (ratio 2):', proportional ? 'PASS' : 'FAIL', JSON.stringify({ w: after.w, d: after.d }));

// R3: rotiertes Möbel — lokale Achsen
await page.evaluate(() => {
  const s = window.__store.getState();
  s.clearAll();
  s.addFurniture({ kind: 'tisch', x: 0, z: 0, rot: Math.PI / 2, w: 2, d: 1, h: 0.75, label: 'Tisch' });
});
await sleep(400);
// rot 90° (three.js rotation.y): Eck 2 world bei (0.5,-1); Ziehen in world -z
// (Bildschirm oben) vergrößert das lokale w, die lokale Tiefe bleibt 1
p = await page.evaluate(() => window.__worldToScreen(0.5, -1, 0.87));
await page.mouse.move(p.x, p.y); await sleep(100);
await page.mouse.down(); await sleep(100);
await page.mouse.move(p.x, p.y - 100, { steps: 10 }); await sleep(150);
await page.mouse.up(); await sleep(250);
after = await F();
const rotatedOk = after.w > 2.3 && Math.abs(after.d - 1) < 0.15;
console.log('R3 rotated (local axes):', rotatedOk ? 'PASS' : 'FAIL', JSON.stringify({ w: after.w, d: after.d }));

// R4: Shift bereits beim Drag-Start gedrückt -> sofort proportional
await page.evaluate(() => {
  const s = window.__store.getState();
  s.clearAll();
  s.addFurniture({ kind: 'tisch', x: 0, z: 0, rot: 0, w: 2, d: 1, h: 0.75, label: 'Tisch' });
});
await sleep(400);
p = await page.evaluate(() => window.__worldToScreen(1, 0.5, 0.87));
await page.keyboard.down('Shift');
await page.mouse.move(p.x, p.y); await sleep(100);
await page.mouse.down(); await sleep(100);
await page.mouse.move(p.x + 100, p.y + 40, { steps: 10 }); await sleep(150);
await page.mouse.up();
await page.keyboard.up('Shift');
await sleep(250);
after = await F();
const preHeldProportional = Math.abs(after.w / after.d - 2) < 0.05 && after.w > 2.2;
console.log('R4 shift held at drag start:', preHeldProportional ? 'PASS' : 'FAIL', JSON.stringify({ w: after.w, d: after.d }));

console.log('pageerrors:', errors.length === 0 ? 'NONE' : errors.join(' | '));
await browser.close();