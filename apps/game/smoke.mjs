// Smoke test de la rebanada vertical: juega un nivel completo (4º argumento: 1, 2 o 3) solo con el teclado (sin tocar el estado
// interno) y falla ante cualquier error de consola. Uso: node smoke.mjs <url> [rutaChromium] [carpetaCapturas]
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';

const [url, exe, outDir = 'smoke-out', levelKey = '1'] = process.argv.slice(2);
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
const checks = {};
// Con la alarma de fallos ya no se puede probar todas las opciones: se elige la correcta leyendo el
// nivel, con un único fallo deliberado al principio para comprobar que la tarjeta queda descartada.
const levelId = { 1: 'a05', 2: 'a01', 3: 'a03' }[levelKey];
const level = JSON.parse(
  readFileSync(new URL(`../../levels/${levelId}.json`, import.meta.url), 'utf8'),
);
const right = new Set([
  ...level.encounters.flatMap((e) =>
    e.cards.filter((c) => c.effect.kind === 'breach').map((c) => c.label),
  ),
  ...level.fixes.flatMap((f) => f.options.filter((o) => o.correct).map((o) => o.label)),
]);
const wrong = new Set([
  ...level.encounters.flatMap((e) =>
    e.cards.filter((c) => c.effect.kind !== 'breach').map((c) => c.label),
  ),
  ...level.fixes.flatMap((f) => f.options.filter((o) => !o.correct).map((o) => o.label)),
]);
let mistakeMade = false;
const optionTexts = () =>
  page.evaluate(() =>
    window.game.scene
      .getScenes(true)[0]
      .children.list.filter((o) => o.type === 'Text')
      .map((o) => o.text),
  );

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
    const opts = (await optionTexts())
      .map((t) => t.replace(/^Descartada: /, ''))
      .filter((t) => right.has(t) || wrong.has(t));
    if (!mistakeMade) {
      mistakeMade = true;
      const bad = opts.findIndex((t) => wrong.has(t));
      await page.keyboard.press(String(bad + 1));
      await settle();
      checks.discarded = (await optionTexts()).some((t) => t.startsWith('Descartada: '));
    }
    await page.keyboard.press(String(opts.findIndex((t) => right.has(t)) + 1));
    await settle();
    // Panel modal: comprobaciones de accesibilidad (una vez, en el primer panel).
    if (!checks.dialog) {
      await page.waitForSelector('[role=dialog]', { timeout: 5000 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${outDir}/panel.png` });
      const inside = () => page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'));
      const before = await scene();
      const focusStays = [];
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Tab');
        focusStays.push(await inside());
      }
      await page.keyboard.press('ArrowDown'); // no debe llegar a la escena de abajo
      const info = await page.evaluate(() => {
        const d = document.querySelector('[role=dialog]');
        const a = d.querySelector('a');
        return {
          modal: d.getAttribute('aria-modal'),
          labelled: !!document.getElementById(d.getAttribute('aria-labelledby')),
          linkRel: a?.rel ?? null,
          linkHost: a ? new URL(a.href).host : null,
          minFontPx: Math.min(
            ...[...d.querySelectorAll('p,button,h2,a')].map((n) =>
              parseFloat(getComputedStyle(n).fontSize),
            ),
          ),
          scripts: d.querySelectorAll('script').length,
        };
      });
      checks.dialog = {
        ...info,
        focusTrapped: focusStays.every(Boolean),
        sceneUnchanged: (await scene()) === before,
      };
    }
    await page.screenshot({ path: `${outDir}/encounter-resolved-${steps}.png` });
  }
  await page.waitForTimeout(250);
  // En el menú, la tecla numérica elige el nivel (1 = A05, 2 = A01, 3 = A03).
  await page.keyboard.press(current === 'menu' ? levelKey : 'Enter');
  await settle();
  current = await scene();
}
// Tras el hit-stop la escala de tiempo debe volver a 1 (nunca queda el juego congelado).
await page.waitForTimeout(600);
const timeScale = await page.evaluate(() => window.game.scene.getScenes(true)[0].tweens.timeScale);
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
  afterRestart.texts.some((t) => /^Alarma: 0 de 3 {3}Puntaje: 0 {3}Errores: 0/.test(t));
await browser.close();

const d = checks.dialog;
const dialogOk =
  d &&
  d.modal === 'true' &&
  d.labelled &&
  d.focusTrapped &&
  d.sceneUnchanged &&
  d.minFontPx >= 18 &&
  d.scripts === 0 &&
  (d.linkRel?.includes('noopener') ?? false) &&
  /owasp\.org$/.test(d.linkHost ?? '');
const ok =
  current === 'result' &&
  timeScale === 1 &&
  restarted &&
  checks.discarded === true &&
  errors.length === 0 &&
  Boolean(dialogOk);
console.log(
  JSON.stringify(
    {
      finalScene: current,
      restarted,
      discarded: checks.discarded,
      scenesSeen: seen,
      steps,
      errors,
      dialog: checks.dialog,
      ok,
    },
    null,
    2,
  ),
);
process.exit(ok ? 0 : 1);
