import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1280, height: 800 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 100)));
await page.goto('http://localhost:5173', { waitUntil: 'networkidle2' });
await page.waitForSelector('canvas');
await new Promise(r => setTimeout(r, 2000));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// T1 wall select
await page.evaluate(() => { const s = window.__store.getState(); s.clearAll(); s.addWall({x:-2,z:-2},{x:2,z:-2}); s.setTool('select'); });
await sleep(400);
let p = await page.evaluate(() => window.__worldToScreen(0, -2));
await page.mouse.click(p.x, p.y); await sleep(250);
let st = await page.evaluate(() => window.__store.getState());
console.log('T1 wall select:', st.selectedIds.length === 1 ? 'PASS' : 'FAIL');

// T2 wall drag pure-Z + camera static
const camBefore = await page.evaluate(() => window.__cameraPos());
p = await page.evaluate(() => window.__worldToScreen(0, -2));
await page.mouse.move(p.x, p.y); await sleep(100);
await page.mouse.down(); await sleep(100);
await page.mouse.move(p.x, p.y - 100, { steps: 8 }); await sleep(100);
await page.mouse.up(); await sleep(250);
st = await page.evaluate(() => ({ wall: window.__store.getState().walls[0], cam: window.__cameraPos() }));
const movedZ = Math.abs(st.wall.a.z - (-2)) > 0.5 && Math.abs(st.wall.a.x - (-2)) < 0.15;
const camSame = Math.abs(camBefore.y - st.cam.y) < 0.01 && Math.abs(camBefore.x - st.cam.x) < 0.01;
console.log('T2 wall drag pure-Z:', movedZ ? 'PASS' : 'FAIL', '| camera static:', camSame ? 'PASS' : 'FAIL', '| wall:', JSON.stringify(st.wall.a));

// T3 door select + inspector (door alone; with a wall the wall is in front)
await page.evaluate(() => { const s = window.__store.getState(); s.clearAll(); s.addDoor({x:-0.45,z:0},{x:0.45,z:0}); s.setTool('select'); });
await sleep(400);
p = await page.evaluate(() => window.__worldToScreen(0, 0));
await page.mouse.click(p.x, p.y); await sleep(300);
st = await page.evaluate(() => ({ sel: window.__store.getState().selectedIds, inspector: !!document.querySelector('.inspector .tool-btn.danger') }));
console.log('T3 door select+inspector:', st.sel && st.inspector ? 'PASS' : 'FAIL');

// T4 delete door via button
if (st.inspector) {
  await page.click('.inspector .tool-btn.danger'); await sleep(250);
  const n = await page.evaluate(() => window.__store.getState().doors.length);
  console.log('T4 delete door button:', n === 0 ? 'PASS' : 'FAIL');
}

// T5 door drag
await page.evaluate(() => { const s = window.__store.getState(); s.clearAll(); s.addDoor({x:-0.45,z:0},{x:0.45,z:0}); s.setTool('select'); });
await sleep(400);
p = await page.evaluate(() => window.__worldToScreen(0, 0));
await page.mouse.move(p.x, p.y); await sleep(100);
await page.mouse.down(); await sleep(100);
await page.mouse.move(p.x + 80, p.y + 80, { steps: 8 }); await sleep(100);
await page.mouse.up(); await sleep(250);
st = await page.evaluate(() => window.__store.getState().doors[0]);
console.log('T5 door drag:', Math.abs(st.x) > 0.2 || Math.abs(st.z) > 0.2 ? 'PASS' : 'FAIL', JSON.stringify({x:+st.x.toFixed(2), z:+st.z.toFixed(2)}));

// T6 furniture drag + overlap red (smoke)
await page.evaluate(() => {
  const s = window.__store.getState(); s.clearAll();
  s.addFurniture({ kind: 'sofa', x: 0, z: 0, rot: 0, w: 2, d: 0.9, h: 0.85, label: 'Sofa' });
  s.addFurniture({ kind: 'table', x: 0.5, z: 0.2, rot: 0, w: 1.6, d: 0.9, h: 0.75, label: 'Tisch' });
  s.setTool('select');
});
await sleep(400);
p = await page.evaluate(() => window.__worldToScreen(-0.5, 0));
await page.mouse.move(p.x, p.y); await sleep(100);
await page.mouse.down(); await sleep(100);
await page.mouse.move(p.x - 100, p.y, { steps: 8 }); await sleep(100);
await page.mouse.up(); await sleep(250);
st = await page.evaluate(() => window.__store.getState().furniture[0]);
console.log('T6 furniture drag:', Math.abs(st.x - 0) > 0.3 ? 'PASS' : 'FAIL', JSON.stringify({x:+st.x.toFixed(2), z:+st.z.toFixed(2)}));

console.log('JS errors:', errors.length ? errors : 'none');
await browser.close();
