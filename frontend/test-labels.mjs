import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1280, height: 800 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.stack?.split('\n').slice(0,4).join(' | ')));
await page.goto('http://localhost:5173', { waitUntil: 'networkidle2' });
await page.waitForSelector('canvas');
await new Promise(r => setTimeout(r, 2000));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await page.evaluate(() => {
  const s = window.__store.getState(); s.clearAll();
  s.addFurniture({ kind: 'sofa', x: 0, z: 0, rot: 0, w: 2, d: 0.9, h: 0.85, label: 'Sofa' });
  s.addDimension({x:0,z:0}, {x:3,z:0}, 0.3, '3.00 m');
  s.addDoor({ x: -0.45, z: 2 }, { x: 0.45, z: 2 });
});
await sleep(400);
let n = await page.evaluate(() => document.querySelectorAll('.label').length);
console.log('labels shown:', n, n === 3 ? 'PASS' : 'FAIL');

// toggle off via checkbox
await page.evaluate(() => window.__store.getState().setShowLabels(false));
await sleep(400);
n = await page.evaluate(() => document.querySelectorAll('.label').length);
console.log('labels after toggle off:', n, n === 0 ? 'PASS' : 'FAIL');

await page.evaluate(() => window.__store.getState().setShowLabels(true));
await sleep(400);
n = await page.evaluate(() => document.querySelectorAll('.label').length);
console.log('labels after toggle on:', n, n === 3 ? 'PASS' : 'FAIL');
await browser.close();
