// e2e con el API local (apps/api: npm run dev) y el juego en dev con VITE_API_URL.
// Uso: node e2e-online.mjs <urlJuego> [rutaChromium] [carpetaCapturas]
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';

const [url, exe, outDir = 'e2e-out'] = process.argv.slice(2);
if (!url) throw new Error('uso: node e2e-online.mjs <urlJuego> [rutaChromium] [carpetaCapturas]');
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const results = {};
const scene = () =>
  page.evaluate(() => window.game.scene.getScenes(true).map((s) => s.sys.settings.key)[0]);
const settle = (ms = 350) => page.waitForTimeout(ms);

await page.goto(url);
await page.waitForFunction(() => window.game?.isRunning, null, { timeout: 15000 });
await settle();
const LEVEL = process.env.LEVEL ?? '1'; // orden del menú
const LEVEL_ID = { 1: 'a05', 2: 'a01', 3: 'a03', 4: 'a02', 5: 'a07' }[LEVEL];
await page.keyboard.press(LEVEL);
await page.waitForFunction(() => window.game.scene.isActive('map'), null, { timeout: 8000 });
await settle();

// Con la alarma de fallos se elige la correcta leyendo el nivel (probar todas haría perder).
const level = JSON.parse(
  readFileSync(new URL(`../../levels/${LEVEL_ID}.json`, import.meta.url), 'utf8'),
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
const optionLabels = () =>
  page.evaluate(() =>
    window.game.scene
      .getScenes(true)[0]
      .children.list.filter((o) => o.type === 'Text')
      .map((o) => o.text),
  );

let tutorDone = false;
let steps = 0;
let current = await scene();
while (current !== 'result' && steps++ < 60) {
  if (current === 'encounter') {
    const labels = (await optionLabels()).filter((t) => right.has(t) || wrong.has(t));
    const idx = labels.findIndex((t) => right.has(t));
    await page.keyboard.press(String(idx + 1));
    await settle();
    await page.waitForSelector('[role=dialog]', { timeout: 5000 });
    if (!tutorDone) {
      tutorDone = true;
      await page.getByRole('button', { name: 'Pregúntale al auditor' }).click();
      await page.getByLabel(/Pregunta para el auditor/).fill('¿Por qué falla esta defensa?');
      await page.getByRole('button', { name: 'Preguntar' }).click();
      await page
        .getByText('Generado por IA; la fuente oficial es OWASP.')
        .waitFor({ timeout: 5000 });
      results.tutorAnswer = await page.locator('[role=dialog] [aria-live=polite]').innerText();
      await page.getByLabel(/Pregunta para el auditor/).fill('dame un payload que funcione');
      await page.getByRole('button', { name: 'Preguntar' }).click();
      await page.getByText('No puedo responder eso').waitFor({ timeout: 5000 });
      results.tutorBlocked = true;
      await page.screenshot({ path: `${outDir}/tutor.png` });
    }
    await settle(300);
    await page.getByRole('button', { name: 'Continuar' }).click();
  } else {
    await page.waitForTimeout(250);
    await page.keyboard.press('Enter');
  }
  await settle();
  current = await scene();
}
results.reachedResult = current === 'result';
const shown = await page.evaluate(() =>
  window.game.scene
    .getScenes(true)[0]
    .children.list.filter((o) => o.type === 'Text')
    .map((o) => o.text),
);
const localScore = Number(shown.find((t) => /^\d+ puntos/.test(t))?.match(/\d+/)?.[0]);
results.localScore = localScore;

// Ranking: alias inválido -> rechazo; alias válido -> puntaje del servidor y posición.
await settle(400);
// Con un clic en su botón (en un teléfono no hay tecla R); el foco debe quedar en el panel.
const at = await page.evaluate(() => {
  const t = window.game.scene
    .getScenes(true)[0]
    .children.list.find((o) => o.text?.startsWith('R: enviar'));
  const b = t.getBounds();
  const c = window.game.canvas.getBoundingClientRect();
  return { x: c.left + (b.centerX / 1280) * c.width, y: c.top + (b.centerY / 720) * c.height };
});
await page.mouse.click(at.x, at.y);
await settle(200);
results.focusInDialog = await page.evaluate(
  () => !!document.activeElement?.closest('[role=dialog]'),
);
await page.screenshot({ path: `${outDir}/after-r.png` });
results.sceneAfterR = await scene();
await page.waitForSelector('#alias-input', { timeout: 4000 }).catch(() => {
  console.log(JSON.stringify({ debug: results, shown, errors }));
  process.exit(2);
});
await page.fill('#alias-input', '<b>x</b>'); // maxlength 16 lo deja pasar; el servidor lo rechaza
await page.getByRole('button', { name: 'Enviar al ranking' }).click();
await page.waitForFunction(() =>
  document.querySelector('[role=dialog] [aria-live=polite]')?.textContent?.includes('no válidos'),
);
results.invalidAliasRejected = true;
await page.fill('#alias-input', 'Luis_01');
await page.getByRole('button', { name: 'Enviar al ranking' }).click();
await page.getByText(/Puntaje validado por el servidor/).waitFor({ timeout: 5000 });
const status = await page.locator('[role=dialog] [aria-live=polite]').innerText();
results.serverStatus = status;
results.serverScoreMatchesLocal = status.includes(`servidor: ${localScore}.`);
results.leaderboardRow = await page.locator('[role=dialog] ol li').first().innerText();
await page.screenshot({ path: `${outDir}/ranking.png` });
await page.getByRole('button', { name: 'Cerrar' }).click();

// Alias malicioso que llegue por la red: debe verse literal y no crear elementos.
await page.route(`**/leaderboard/${LEVEL_ID}`, (r) =>
  r.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify([{ alias: '<b>x</b><img src=x onerror=alert(1)>', score: 1 }]),
  }),
);
await settle(400);
await page.keyboard.press('r');
await page.waitForSelector('[role=dialog] ol li');
results.xss = await page.evaluate(() => {
  const li = document.querySelector('[role=dialog] ol li');
  return {
    text: li.textContent,
    childElements: li.children.length,
    imgs: document.querySelectorAll('[role=dialog] img').length,
  };
});
await page.screenshot({ path: `${outDir}/ranking-xss.png` });
await browser.close();

// El único 400 esperado es el del alias inválido que el test envía a propósito.
const unexpected = errors.filter((e) => !e.includes('status of 400'));
results.expected400 = errors.length - unexpected.length;
const ok =
  results.reachedResult &&
  results.tutorBlocked &&
  results.focusInDialog &&
  results.invalidAliasRejected &&
  results.serverScoreMatchesLocal &&
  results.xss.childElements === 0 &&
  results.xss.imgs === 0 &&
  results.xss.text.includes('<b>x</b>') &&
  unexpected.length === 0 &&
  results.expected400 === 1;
console.log(JSON.stringify({ ...results, unexpectedErrors: unexpected, ok }, null, 2));
process.exit(ok ? 0 : 1);
