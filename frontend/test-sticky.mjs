// Regression: wall must NOT keep moving after pointer release.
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

async function stickyTest(kind) {
  await page.evaluate((k) => {
    const s = window.__store.getState();
    s.clearAll();
    if (k === 'wall') s.addWall({ x: 0, z: 0 }, { x: 2, z: 0 });
    else if (k === 'door') s.addDoor({ x: -0.45, z: 0 }, { x: 0.45, z: 0 });
    else s.addFurniture({ kind: 'sofa', x: 0, z: 0, rot: 0, w: 2, d: 0.9, h: 0.85, label: 'Sofa' });
    s.setTool('select');
  }, kind);
  await sleep(400);

  const p = await page.evaluate((k) => window.__worldToScreen(k === 'wall' ? 1 : 0, 0), kind);
  await page.mouse.move(p.x, p.y); await sleep(100);
  await page.mouse.down(); await sleep(100);
  await page.mouse.move(p.x + 60, p.y + 60, { steps: 6 }); await sleep(100);
  await page.mouse.up(); await sleep(150);

  // state right after release
  const after = await page.evaluate((k) => {
    const s = window.__store.getState();
    const ent = k === 'wall' ? s.walls[0] : k === 'door' ? s.doors[0] : s.furniture[0];
    return { dragActive: s.dragActive, pos: { x: ent.x ?? ent.a.x, z: ent.z ?? ent.a.z } };
  }, kind);

  // now move the mouse far away WITHOUT button, then check nothing moved
  await page.mouse.move(p.x + 300, p.y - 200, { steps: 5 });
  await sleep(300);
  const later = await page.evaluate((k) => {
    const s = window.__store.getState();
    const ent = k === 'wall' ? s.walls[0] : k === 'door' ? s.doors[0] : s.furniture[0];
    return { pos: { x: ent.x ?? ent.a.x, z: ent.z ?? ent.a.z } };
  }, kind);

  const stuck = Math.abs(after.pos.x - later.pos.x) > 0.05 || Math.abs(after.pos.z - later.pos.z) > 0.05;
  console.log(`${kind} sticky-after-release:`, !stuck && !after.dragActive ? 'PASS' : 'FAIL',
    '| dragActive after up:', after.dragActive,
    '| moved after release:', stuck,
    '| pos:', JSON.stringify({ x: +after.pos.x.toFixed(2), z: +after.pos.z.toFixed(2) }));
}

await stickyTest('wall');
await stickyTest('door');
await stickyTest('furn');

// also: release OUTSIDE the canvas (window edge) must end the drag
await page.evaluate(() => { const s = window.__store.getState(); s.clearAll(); s.addWall({ x: 0, z: 0 }, { x: 2, z: 0 }); s.setTool('select'); });
await sleep(400);
const wp = await page.evaluate(() => window.__worldToScreen(1, 0));
await page.mouse.move(wp.x, wp.y); await sleep(100);
await page.mouse.down(); await sleep(100);
await page.mouse.move(5, 5, { steps: 4 }); await sleep(100);
await page.mouse.up(); await sleep(300);
const st = await page.evaluate(() => window.__store.getState().dragActive);
console.log('release off-object ends drag:', st === false ? 'PASS' : 'FAIL');

console.log('JS errors:', errors.length ? errors : 'none');
await browser.close();
