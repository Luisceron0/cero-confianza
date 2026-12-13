// Comprobación de la aventura gráfica en A01: se juega con el ratón sobre los objetos del escenario
// (aciertos y fallos), con las tarjetas solo donde no hay objetos, y se verifica puntaje y alarma.
// Uso: node spots-check.mjs <urlDev> [rutaChromium]
import { chromium } from 'playwright-core';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, exe] = process.argv.slice(2);
if (!url) throw new Error('uso: node spots-check.mjs <urlDev> [rutaChromium]');
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const checks = {};

const scene = () =>
  page.evaluate(() => window.game.scene.getScenes(true).map((s) => s.sys.settings.key)[0]);
const texts = () =>
  page.evaluate(() =>
    window.game.scene
      .getScenes(true)[0]
      .children.list.filter((o) => o.type === 'Text')
      .map((o) => o.text),
  );
// Coordenadas lógicas (1280x720) -> píxeles de la página.
async function click(x, y) {
  const r = await page.evaluate(() => {
    const b = window.game.canvas.getBoundingClientRect();
    return { l: b.left, t: b.top, w: b.width, h: b.height };
  });
  await page.mouse.click(r.l + (x / 1280) * r.w, r.t + (y / 720) * r.h);
}
async function hover(x, y) {
  const r = await page.evaluate(() => {
    const b = window.game.canvas.getBoundingClientRect();
    return { l: b.left, t: b.top, w: b.width, h: b.height };
  });
  await page.mouse.move(r.l + (x / 1280) * r.w, r.t + (y / 720) * r.h);
}
// Un clic examina (pista gratis, la alarma no se mueve); Enter, o el botón, prueba ahí.
const tryClick = async (x, y) => {
  const before = await alarm();
  await click(x, y);
  await page.waitForTimeout(300);
  checks['examinar no cuesta alarma'] =
    (checks['examinar no cuesta alarma'] ?? true) && (await alarm()) === before;
  await page.keyboard.press('Enter');
};
const PROP_X = 640;
const FLOOR_Y = 340;
const at = (r) => [PROP_X + r.x + r.w / 2, FLOOR_Y + r.y + r.h / 2];
const alarm = async () => (await texts()).find((t) => t.startsWith('Alarma:')) ?? '';
const closePanel = async () => {
  await page.waitForFunction(() => !!document.querySelector('[role=dialog]'), null, {
    timeout: 8000,
  });
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
};
const enterRoom = async () => {
  await page.waitForFunction(() => window.game.scene.getScenes(true)[0].sys.settings.key === 'map');
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
};

await page.goto(url);
await page.waitForFunction(() => window.game?.isRunning);
await page.waitForTimeout(600);
await page.keyboard.press('2');
await page.waitForTimeout(600);
if ((await scene()) === 'menu') await page.keyboard.press('Enter');
await page.waitForTimeout(600);

// 1. Inicio de sesión: clic en el puesto de identificación (carta correcta).
await enterRoom();
// Resaltado: pasar el ratón por cada objeto lo resalta, también si su tarjeta ya tenía el foco.
const glowOn = () =>
  page.evaluate(() => window.game.scene.getScenes(true)[0].stage.glow.commandBuffer.length > 0);
const clearGlow = () =>
  page.evaluate(() => window.game.scene.getScenes(true)[0].stage.highlight([]));
const lit = [];
for (const r of [
  { x: -104, y: -120, w: 84, h: 120 },
  { x: 0, y: -112, w: 92, h: 112 },
]) {
  await hover(...at(r)); // la tarjeta de este objeto toma el foco
  await page.waitForTimeout(150);
  await clearGlow();
  await hover(5, 5);
  await hover(...at(r)); // otra vez: su tarjeta ya tiene el foco y aun así debe resaltarse
  await page.waitForTimeout(150);
  lit.push(await glowOn());
}
checks['pasar el ratón resalta cada objeto'] = lit.every(Boolean);
await hover(...at({ x: -104, y: -120, w: 84, h: 120 }));
await page.waitForTimeout(150);
await tryClick(...at({ x: -104, y: -120, w: 84, h: 120 }));
await closePanel();

// 2. Cortina: clic en la cortina (destapa el botón y elige la carta).
await enterRoom();
await tryClick(...at({ x: -96, y: -190, w: 192, h: 160 }));
checks['la cortina se enrolla y el panel explica'] = await page
  .waitForFunction(() => !!document.querySelector('[role=dialog]'), null, { timeout: 8000 })
  .then(() => true)
  .catch(() => false);
await closePanel();

// 3. Casilleros: primero el propio (102, fallo), luego otro (101, acierto).
await enterRoom();
await tryClick(...at({ x: -38, y: -150, w: 76, h: 150 }));
await page.waitForTimeout(500);
checks['un clic equivocado cuenta como fallo (alarma 1 de 3)'] = (await alarm()).includes('1 de 3');
await tryClick(...at({ x: -118, y: -150, w: 76, h: 150 }));
await closePanel();

// 4. Torniquete: la pantalla (fallo) y luego la barrera (acierto).
await enterRoom();
await tryClick(...at({ x: -70, y: -186, w: 140, h: 48 }));
await page.waitForTimeout(500);
checks['segundo fallo (alarma 2 de 3)'] = (await alarm()).includes('2 de 3');
await tryClick(...at({ x: -34, y: -112, w: 90, h: 112 }));
await closePanel();

// 5. Archivo: el cajón que se abre con solo pedir su número (factura de otra persona).
await enterRoom();
await tryClick(...at({ x: -58, y: -62, w: 116, h: 54 }));
await closePanel();

// 6. Defensa: se elige el arreglo correcto por su texto.
for (let g = 0; g < 4 && (await scene()) !== 'result'; g++) {
  if ((await scene()) === 'map') {
    await enterRoom();
    continue;
  }
  const t = await texts();
  const opts = t.filter((x) => /^(Verificar|Ocultar|Cambiar|Confiar)/.test(x));
  const k = opts.findIndex((x) => x.startsWith('Verificar'));
  if (k >= 0) await page.keyboard.press(String(k + 1));
  await page
    .waitForFunction(() => !!document.querySelector('[role=dialog]'), null, { timeout: 8000 })
    .catch(() => undefined);
  await page.waitForTimeout(300);
  const detail = await page.evaluate(
    () => document.querySelector('[role=dialog]')?.textContent ?? '',
  );
  checks['el panel del arreglo explica qué, por qué y cuándo'] =
    /Qué hace/.test(detail) && /Por qué funciona/.test(detail) && /Cuándo aplica/.test(detail);
  await closePanel();
}
await page.waitForFunction(
  () => window.game.scene.getScenes(true)[0].sys.settings.key === 'result',
  null,
  { timeout: 8000 },
);
const end = await texts();
checks['termina con 520 puntos (6 aciertos, 2 fallos)'] = end.some((x) =>
  x.startsWith('520 puntos'),
);
await page.screenshot({ path: join(tmpdir(), 'cc-spots-final.png') });
await browser.close();
const ok = Object.values(checks).every(Boolean) && errors.length === 0;
console.log(JSON.stringify({ checks, errors, ok }, null, 2));
process.exit(ok ? 0 : 1);
