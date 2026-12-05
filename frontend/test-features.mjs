// Feature tests: wall-by-drag, wall kinks, door click-insert, multi-select, sticky inspector on left click
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1280, height: 800 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
await page.goto('http://localhost:5173', { waitUntil: 'networkidle2' });
await page.waitForSelector('canvas');
await new Promise(r => setTimeout(r, 2000));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const w2s = (x, z) => page.evaluate(([x, z]) => window.__worldToScreen(x, z), [x, z]);
const state = () => page.evaluate(() => window.__store.getState());
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  | ' + extra : ''}`);
  if (ok) pass++; else fail++;
};

// ---------- F1a: wall via press-drag-release ----------
await page.evaluate(() => { const s = window.__store.getState(); s.clearAll(); s.setTool('wall'); });
await sleep(300);
let a = await w2s(-2, -2), b = await w2s(2, -2);
await page.mouse.move(a.x, a.y); await sleep(80);
await page.mouse.down(); await sleep(80);
await page.mouse.move(b.x, b.y, { steps: 10 }); await sleep(80);
await page.mouse.up(); await sleep(250);
let st = await state();
check('F1a wall via drag', st.walls.length === 1
  && Math.abs(st.walls[0].a.x - -2) < 0.15 && Math.abs(st.walls[0].a.z - -2) < 0.15
  && Math.abs(st.walls[0].b.x - 2) < 0.15 && Math.abs(st.walls[0].b.z - -2) < 0.15,
  st.walls[0] ? `a=${st.walls[0].a.x.toFixed(2)},${st.walls[0].a.z.toFixed(2)} b=${st.walls[0].b.x.toFixed(2)},${st.walls[0].b.z.toFixed(2)}` : 'no wall');

// ---------- F1b: two-click wall still works ----------
await page.evaluate(() => { const s = window.__store.getState(); s.clearAll(); s.setTool('wall'); });
await sleep(300);
a = await w2s(-1, 3); b = await w2s(2, 3);
await page.mouse.click(a.x, a.y); await sleep(200);
await page.mouse.click(b.x, b.y); await sleep(250);
st = await state();
check('F1b wall via two clicks', st.walls.length === 1
  && Math.abs(st.walls[0].a.x - -1) < 0.15 && Math.abs(st.walls[0].b.x - 2) < 0.15,
  st.walls[0] ? `a=${st.walls[0].a.x.toFixed(2)},${st.walls[0].a.z.toFixed(2)} b=${st.walls[0].b.x.toFixed(2)},${st.walls[0].b.z.toFixed(2)}` : 'no wall');

// ---------- F2a: kink via midpoint handle drag ----------
await page.evaluate(() => {
  const s = window.__store.getState(); s.clearAll();
  s.addWall({ x: 0, z: 0 }, { x: 2, z: 0 });
  const id = window.__store.getState().walls[0].id;
  s.setTool('select');
  window.__store.getState().setSelected(id);
});
await sleep(300);
a = await w2s(1, 0); b = await w2s(1, 0.8);
await page.mouse.move(a.x, a.y); await sleep(80);
await page.mouse.down(); await sleep(80);
await page.mouse.move(b.x, b.y, { steps: 8 }); await sleep(80);
await page.mouse.up(); await sleep(250);
st = await state();
const kink = st.walls[0].points?.[0];
check('F2a kink inserted by midpoint drag', st.walls[0].points?.length === 1
  && Math.abs(kink.x - 1) < 0.15 && Math.abs(kink.z - 0.8) < 0.15,
  `points=${JSON.stringify(st.walls[0].points)}`);

// ---------- F2b: kink removed by double-click ----------
a = await w2s(1, 0.8);
await page.mouse.move(a.x, a.y);
await page.mouse.down(); await page.mouse.up(); await sleep(60);
await page.mouse.down({ clickCount: 2 }); await page.mouse.up({ clickCount: 2 }); await sleep(300);
st = await state();
check('F2b kink removed by double-click', !st.walls[0].points || st.walls[0].points.length === 0,
  `points=${JSON.stringify(st.walls[0].points)}`);

// ---------- F2c: wall length via endpoint handle drag ----------
await page.evaluate(() => {
  const s = window.__store.getState(); s.clearAll();
  s.addWall({ x: 0, z: 0 }, { x: 2, z: 0 });
  const id = window.__store.getState().walls[0].id;
  s.setTool('select');
  window.__store.getState().setSelected(id);
});
await sleep(300);
a = await w2s(2, 0); b = await w2s(3.2, 0);
await page.mouse.move(a.x, a.y); await sleep(80);
await page.mouse.down(); await sleep(80);
await page.mouse.move(b.x, b.y, { steps: 8 }); await sleep(80);
await page.mouse.up(); await sleep(250);
st = await state();
check('F2c endpoint drag changes length', Math.abs(st.walls[0].b.x - 3.2) < 0.2 && Math.abs(st.walls[0].a.x) < 0.15,
  `a=${st.walls[0].a.x.toFixed(2)},${st.walls[0].a.z.toFixed(2)} b=${st.walls[0].b.x.toFixed(2)},${st.walls[0].b.z.toFixed(2)}`);

// ---------- F2d: door inserted by single click near a wall ----------
await page.evaluate(() => {
  const s = window.__store.getState(); s.clearAll();
  s.addWall({ x: 0, z: 0 }, { x: 4, z: 0 });
  s.setTool('door');
});
await sleep(300);
a = await w2s(2, 0.2);
await page.mouse.click(a.x, a.y); await sleep(300);
st = await state();
const door = st.doors[0];
check('F2d door by click near wall', st.doors.length === 1
  && Math.abs(door.x - 2) < 0.15 && Math.abs(door.z) < 0.15
  && Math.abs(door.rot) < 0.1 && Math.abs(door.width - 0.9) < 0.01,
  door ? `x=${door.x.toFixed(2)} z=${door.z.toFixed(2)} rot=${door.rot.toFixed(2)} w=${door.width}` : 'no door');

// ---------- F3a: rubber-band multi-selection ----------
await page.evaluate(() => {
  const s = window.__store.getState(); s.clearAll();
  s.addFurniture({ kind: 'sofa', x: 0, z: 0, rot: 0, w: 2, d: 0.9, h: 0.85, label: 'Sofa' });
  s.addFurniture({ kind: 'tisch', x: 1.5, z: 0, rot: 0, w: 1.6, d: 0.9, h: 0.75, label: 'Tisch' });
  s.setTool('select');
});
await sleep(300);
a = await w2s(-1, -1); b = await w2s(2.5, 1);
await page.mouse.move(a.x, a.y); await sleep(80);
await page.mouse.down(); await sleep(80);
await page.mouse.move(b.x, b.y, { steps: 10 }); await sleep(80);
await page.mouse.up(); await sleep(300);
st = await state();
check('F3a rubber band selects both furniture', st.selectedIds.length === 2, `selected=${JSON.stringify(st.selectedIds)}`);

// ---------- F3b: group drag preserves relative offsets ----------
const before = st.furniture.map(f => ({ x: f.x, z: f.z }));
a = await w2s(0, 0);
await page.mouse.move(a.x, a.y); await sleep(80);
await page.mouse.down(); await sleep(80);
await page.mouse.move(a.x + 60, a.y, { steps: 8 }); await sleep(80);
await page.mouse.up(); await sleep(250);
st = await state();
const relBefore = before[1].x - before[0].x;
const relAfter = st.furniture[1].x - st.furniture[0].x;
const moved0 = Math.abs(st.furniture[0].x - before[0].x) > 0.3;
const moved1 = Math.abs(st.furniture[1].x - before[1].x) > 0.3;
check('F3b group drag moves all, ratio kept', st.selectedIds.length === 2 && moved0 && moved1 && Math.abs(relAfter - relBefore) < 0.05,
  `rel ${relBefore.toFixed(2)} -> ${relAfter.toFixed(2)}, moved ${moved0}/${moved1}`);

// ---------- F3c: shift+click adds to selection ----------
await page.evaluate(() => {
  const s = window.__store.getState();
  s.addFurniture({ kind: 'stuhl', x: 3, z: 3, rot: 0, w: 0.45, d: 0.5, h: 0.9, label: 'Stuhl' });
  // note: addFurniture selects the new one + switches to select tool; restore multi-selection
  s.setSelectedMany([s.furniture[0].id, s.furniture[1].id]);
});
await sleep(300);
a = await w2s(3, 3);
await page.keyboard.down('Shift');
await page.mouse.click(a.x, a.y); await sleep(120);
await page.keyboard.up('Shift'); await sleep(250);
st = await state();
check('F3c shift+click adds third item', st.selectedIds.length === 3, `selected=${st.selectedIds.length}`);

// ---------- F3d: multi inspector visible, rotate all ----------
const multiPanel = await page.evaluate(() => {
  const el = document.querySelector('.inspector');
  return el ? el.textContent.includes('Objekte') : false;
});
check('F3d multi inspector shown', multiPanel);
const rotBefore = (await state()).furniture.map(f => f.rot);
await page.evaluate(() => {
  const btns = [...document.querySelectorAll('.inspector .tool-btn.small')];
  const b = btns.find(x => x.textContent.includes('drehen'));
  if (b) b.click();
});
await sleep(250);
st = await state();
const rotDelta = st.furniture[0].rot - rotBefore[0];
check('F3e rotate-all changes rotation of all selected', st.furniture.every((f, i) => Math.abs((f.rot - rotBefore[i]) - rotDelta) < 1e-6 && Math.abs(rotDelta) > 0.01),
  `delta=${(rotDelta * 180 / Math.PI).toFixed(1)}°`);

// ---------- F4: left click keeps inspector open after mouse leaves ----------
await page.evaluate(() => {
  const s = window.__store.getState(); s.clearAll();
  s.addFurniture({ kind: 'sofa', x: 0, z: 0, rot: 0, w: 2, d: 0.9, h: 0.85, label: 'Sofa' });
  s.setTool('select');
});
await sleep(300);
a = await w2s(0, 0);
await page.mouse.click(a.x, a.y); await sleep(300);
let r1 = await page.evaluate(() => ({
  sel: window.__store.getState().selectedIds.length,
  inspector: !!document.querySelector('.inspector'),
}));
await page.mouse.move(60, 60, { steps: 5 }); await sleep(300);
let r2 = await page.evaluate(() => ({
  sel: window.__store.getState().selectedIds.length,
  inspector: !!document.querySelector('.inspector .inspector-title'),
}));
check('F4 left click: selection + panel stay open after mouse leaves', r1.sel === 1 && r1.inspector && r2.sel === 1 && r2.inspector,
  `after click sel=${r1.sel} insp=${r1.inspector} | after move sel=${r2.sel} insp=${r2.inspector}`);

// ---------- F3f: rubber band selects wall + furniture together, group drag moves both ----------
await page.evaluate(() => {
  const s = window.__store.getState(); s.clearAll();
  s.addWall({ x: -1, z: -1 }, { x: 1, z: -1 });
  s.addFurniture({ kind: 'sofa', x: 0, z: 0, rot: 0, w: 2, d: 0.9, h: 0.85, label: 'Sofa' });
  s.setTool('select');
});
await sleep(300);
a = await w2s(-2, -2); b = await w2s(2, 2);
await page.mouse.move(a.x, a.y); await sleep(80);
await page.mouse.down(); await sleep(80);
await page.mouse.move(b.x, b.y, { steps: 10 }); await sleep(80);
await page.mouse.up(); await sleep(300);
st = await state();
check('F3f rubber band selects wall + furniture', st.selectedIds.length === 2, `selected=${st.selectedIds.length}`);
const wallBefore = { ...st.walls[0].a };
const furnBefore = { x: st.furniture[0].x, z: st.furniture[0].z };
a = await w2s(0, 0); // sofa center
const dragTarget = await w2s(1, 1);
await page.mouse.move(a.x, a.y); await sleep(80);
await page.mouse.down(); await sleep(80);
await page.mouse.move(dragTarget.x, dragTarget.y, { steps: 8 }); await sleep(80);
await page.mouse.up(); await sleep(250);
st = await state();
const dWall = Math.hypot(st.walls[0].a.x - wallBefore.x, st.walls[0].a.z - wallBefore.z);
const dFurn = Math.hypot(st.furniture[0].x - furnBefore.x, st.furniture[0].z - furnBefore.z);
check('F3g group drag moves wall + furniture by same delta', dWall > 0.3 && Math.abs(dWall - dFurn) < 0.05,
  `wall moved ${dWall.toFixed(2)} m, furn moved ${dFurn.toFixed(2)} m`);

console.log(`\n${pass} passed, ${fail} failed`);
console.log('JS errors:', errors.length ? errors : 'none');
await browser.close();
process.exit(fail ? 1 : 0);
