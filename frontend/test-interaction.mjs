// Headless interaction test for the Raumplaner (dev server must be running).
import puppeteer from 'puppeteer-core';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL = 'http://localhost:5173';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=swiftshader'],
  defaultViewport: { width: 1280, height: 800 },
});

const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

await page.goto(URL, { waitUntil: 'networkidle2' });
await page.waitForSelector('canvas');
await sleep(1500);

// expose store
const hasStore = await page.evaluate(() => !!window.__store);
console.log('store exposed:', hasStore);
if (!hasStore) { console.log('FAIL: no store'); process.exit(1); }

const state = () => page.evaluate(() => {
  const s = window.__store.getState();
  return { walls: s.walls, doors: s.doors, selectedId: s.selectedId, tool: s.tool };
});

async function reset() {
  await page.evaluate(() => {
    const s = window.__store.getState();
    s.clearAll();
    s.setTool('wall');
  });
}

// ---------- Test 1: wall can be selected by click ----------
await reset();
await page.evaluate(() => {
  const s = window.__store.getState();
  s.addWall({ x: -2, z: -2 }, { x: 2, z: -2 });
  s.setTool('select');
});
await sleep(300);
let wallPos = await page.evaluate(() => window.__worldToScreen(0, -2));
await page.mouse.click(wallPos.x, wallPos.y);
await sleep(200);
let st = await state();
console.log('T1 wall click -> selectedId:', st.selectedId, st.selectedId ? 'PASS' : 'FAIL');

// ---------- Test 2: wall drag moves wall, camera stays ----------
const camBefore = await page.evaluate(() => window.__cameraPos());
wallPos = await page.evaluate(() => window.__worldToScreen(0, -2));
await page.mouse.move(wallPos.x, wallPos.y);
await page.mouse.down();
await sleep(100);
await page.mouse.move(wallPos.x, wallPos.y - 100, { steps: 10 });
await sleep(100);
await page.mouse.up();
await sleep(200);
st = await state();
const moved = st.walls[0] && Math.abs(st.walls[0].a.z - (-2)) > 0.05;
const camAfter = await page.evaluate(() => window.__cameraPos());
const camSame = Math.abs(camBefore.x - camAfter.x) < 0.01 && Math.abs(camBefore.y - camAfter.y) < 0.01;
console.log('T2 wall moved:', moved, moved ? 'PASS' : 'FAIL', '| camera static:', camSame, camSame ? 'PASS' : 'FAIL');

// ---------- Test 3: door click keeps selection (inspector stays open) ----------
await reset();
await page.evaluate(() => {
  const s = window.__store.getState();
  s.addWall({ x: -2, z: 0 }, { x: 2, z: 0 });
  s.addDoor({ x: -0.45, z: 0 }, { x: 0.45, z: 0 });
  s.setTool('select');
});
await sleep(300);
let doorPos = await page.evaluate(() => window.__worldToScreen(0, 0));
await page.mouse.click(doorPos.x, doorPos.y);
await sleep(400);
st = await state();
const doorSelected = !!st.selectedId && st.doors.some((d) => d.id === st.selectedId);
console.log('T3 door click -> selected:', doorSelected, doorSelected ? 'PASS' : 'FAIL');

// inspector visible?
const inspectorVisible = await page.evaluate(() => !!document.querySelector('.inspector'));
console.log('T3 inspector open:', inspectorVisible, inspectorVisible ? 'PASS' : 'FAIL');

// ---------- Test 4: delete button removes door ----------
if (inspectorVisible) {
  await page.click('.inspector .tool-btn.danger');
  await sleep(200);
  st = await state();
  console.log('T4 delete door -> doors:', st.doors.length, st.doors.length === 0 ? 'PASS' : 'FAIL');
} else {
  console.log('T4 skipped (no inspector)');
}

// ---------- Test 5: door drag moves door ----------
await reset();
await page.evaluate(() => {
  const s = window.__store.getState();
  s.addDoor({ x: -0.45, z: 0 }, { x: 0.45, z: 0 });
  s.setTool('select');
});
await sleep(300);
doorPos = await page.evaluate(() => window.__worldToScreen(0, 0));
await page.mouse.move(doorPos.x, doorPos.y);
await page.mouse.down();
await sleep(100);
await page.mouse.move(doorPos.x + 80, doorPos.y + 80, { steps: 10 });
await sleep(100);
await page.mouse.up();
await sleep(200);
st = await state();
const doorMoved = st.doors[0] && (Math.abs(st.doors[0].x) > 0.2 || Math.abs(st.doors[0].z) > 0.2);
console.log('T5 door moved:', doorMoved, doorMoved ? 'PASS' : 'FAIL');

console.log('JS errors:', errors.length ? errors : 'none');
await browser.close();