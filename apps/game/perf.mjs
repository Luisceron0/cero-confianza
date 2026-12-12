// Mide el tiempo a la primera lección (primer panel educativo) con red 4G simulada.
// Uso: node perf.mjs <url> <rutaChromium>  sobre el build de producción (sin window.game).
import { chromium } from 'playwright-core';

const [url, exe] = process.argv.slice(2);
if (!url) throw new Error('uso: node perf.mjs <url> [rutaChromium]');
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', {
  offline: false,
  latency: 150, // "Fast 4G" de DevTools aprox.: 150 ms RTT, 1,6 Mbps bajada
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
});
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const t0 = Date.now();
let bytes = 0;
cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
await page.goto(url, { waitUntil: 'commit' });
await page.waitForSelector('canvas', { timeout: 60000 });
const tCanvas = Date.now() - t0;
// Primera lección = primer panel modal ([role=dialog]). Se llega solo con teclado, igual que un jugador.
await page.waitForTimeout(800);
const keys = ['Enter', 'Enter', '1', '2', '3', '4'];
let tPlay = -1;
for (let i = 0; i < 12 && tPlay < 0; i++) {
  await page.keyboard.press(keys[Math.min(i, keys.length - 1)] ?? 'Enter');
  await page.waitForTimeout(450);
  if (await page.$('[role=dialog]')) tPlay = Date.now() - t0 - 450;
}
const nav = await page.evaluate(() => {
  const n = performance.getEntriesByType('navigation')[0];
  return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) };
});
console.log(
  JSON.stringify({
    tCanvasMs: tCanvas,
    tPrimeraLeccionMs: tPlay,
    transferKB: Math.round(bytes / 1024),
    ...nav,
  }),
);
await browser.close();
