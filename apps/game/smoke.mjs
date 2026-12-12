// Smoke test de la rebanada vertical: juega A05 completo solo con el teclado (sin tocar el estado
// interno) y falla ante cualquier error de consola. Uso: node smoke.mjs <url> [rutaChromium] [carpetaCapturas]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const [url, exe, outDir = 'smoke-out'] = process.argv.slice(2);
if (!url) throw new Error('uso: node smoke.mjs <url> [rutaChromium] [carpetaCapturas]');
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on(
  'console',
  (m) => m.type() === 'error' && errors.push(`${m.text()} ${m.location().url ?? ''}`),
);

const scene = () =>
  page.evaluate(() => window.game.scene.getScenes(true).map((s) => s.sys.settings.key)[0]);
const settle = () => page.waitForTimeout(350);
const seen = [];

await page.goto(url);
await page.waitForFunction(() => window.game?.isRunning, null, { timeout: 15000 });
await settle();

let steps = 0;
let current = await scene();
while (current !== 'result' && steps++ < 80) {
  if (!seen.includes(current)) {
    seen.push(current);
    await page.screenshot({ path: `${outDir}/${seen.length}-${current}.png` });
  }
  if (current === 'encounter') {
    // Probar opciones en orden: las incorrectas quedan descartadas, la correcta resuelve.
    for (const key of ['1', '2', '3', '4']) {
      await page.keyboard.press(key);
      await settle();
      if ((await page.evaluate(() => window.game.scene.isActive('encounter'))) === false) break;
    }
    await page.screenshot({ path: `${outDir}/encounter-resolved-${steps}.png` });
  }
  await page.waitForTimeout(250);
  await page.keyboard.press('Enter');
  await settle();
  current = await scene();
}
await page.screenshot({ path: `${outDir}/final-${current}.png` });

// Reinicio: Enter en la pantalla final vuelve al mapa con la partida en cero.
await page.waitForTimeout(400);
await page.keyboard.press('Enter');
await settle();
const afterRestart = await page.evaluate(() => ({
  scene: window.game.scene.getScenes(true).map((s) => s.sys.settings.key)[0],
  texts: window.game.scene
    .getScenes(true)[0]
    .children.list.filter((o) => o.type === 'Text')
    .map((o) => o.text),
}));
const restarted =
  afterRestart.scene === 'map' &&
  afterRestart.texts.some((t) => t.startsWith('Puntaje: 0   Errores: 0'));
await browser.close();

const ok = current === 'result' && restarted && errors.length === 0;
console.log(
  JSON.stringify({ finalScene: current, restarted, scenesSeen: seen, steps, errors, ok }, null, 2),
);
process.exit(ok ? 0 : 1);
