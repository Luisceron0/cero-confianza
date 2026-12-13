// Comprobación de la alarma en el juego real (dev): equivocarse pierde, mantener Enter no elige,
// la derrota no puntúa y se puede reintentar. Uso: node lose-check.mjs <urlDev> [rutaChromium]
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, exe] = process.argv.slice(2);
if (!url) throw new Error('uso: node lose-check.mjs <urlDev> [rutaChromium]');
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
const errors = [];
const checks = {};
const lv = (id) =>
  JSON.parse(readFileSync(new URL(`../../levels/${id}.json`, import.meta.url), 'utf8'));

async function open(menuKey) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  await page.waitForFunction(() => window.game?.isRunning);
  await page.waitForTimeout(600);
  await page.keyboard.press(menuKey);
  await page.waitForTimeout(600);
  if ((await scene(page)) === 'menu') await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  return page;
}
const scene = (p) =>
  p.evaluate(() => window.game.scene.getScenes(true).map((s) => s.sys.settings.key)[0]);
const texts = (p) =>
  p.evaluate(() =>
    window.game.scene
      .getScenes(true)[0]
      .children.list.filter((o) => o.type === 'Text')
      .map((o) => o.text),
  );
// Etiquetas: se elige siempre una incorrecta mirando los textos de las tarjetas en pantalla.
function labelsOf(levelId) {
  const l = lv(levelId);
  const wrong = new Set();
  const right = new Set();
  for (const e of l.encounters)
    for (const c of e.cards) (c.effect.kind === 'breach' ? right : wrong).add(c.label);
  for (const f of l.fixes) for (const o of f.options) (o.correct ? right : wrong).add(o.label);
  return {
    wrong,
    right,
    teaching: new Set(
      l.encounters.filter((e) => e.teaching).flatMap((e) => e.cards.map((c) => c.label)),
    ),
  };
}

for (const [key, id] of [
  ['1', 'a05'],
  ['2', 'a01'],
  ['3', 'a03'],
]) {
  const { wrong, right } = labelsOf(id);
  const p = await open(key);
  let guard = 0;
  while ((await scene(p)) !== 'lost' && guard++ < 40) {
    const s = await scene(p);
    if (s === 'map') await p.keyboard.press('Enter');
    else if (s === 'encounter') {
      const t = await texts(p);
      const clean = t.map((x) => x.replace(/^Descartada: /, ''));
      const idx = clean.filter((x) => wrong.has(x) || right.has(x));
      const open_ = t.filter(
        (x) => !x.startsWith('Descartada: ') && (wrong.has(x) || right.has(x)),
      );
      const bad = open_.find((x) => wrong.has(x));
      const target = bad ?? open_[0];
      if (target) await p.keyboard.press(String(idx.indexOf(target) + 1));
      await p.waitForTimeout(250);
      // Un panel abierto (cruzó una defensa) se cierra con Enter.
      if (await p.evaluate(() => !!document.querySelector('[role=dialog]'))) {
        await p.waitForTimeout(300);
        await p.keyboard.press('Escape');
      }
    }
    await p.waitForTimeout(1100);
  }
  const end = await scene(p);
  const t = await texts(p);
  checks[`${id}: pierde`] = end === 'lost';
  checks[`${id}: pantalla de derrota`] = t.some((x) => /detectaron|sigue vulnerable/.test(x));
  checks[`${id}: dice que no puntúa`] = t.some((x) => /no puntúa ni entra al ranking/.test(x));
  await p.screenshot({ path: join(tmpdir(), `cc-lose-${id}.png`) });
  // Reintentar: Enter vuelve al mapa con la alarma en cero.
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1200);
  const after = await texts(p);
  checks[`${id}: reintento al mapa con alarma 0`] =
    (await scene(p)) === 'map' && after.some((x) => /Alarma: 0 de 3/.test(x));
  await p.close();
}

// Mantener Enter pulsado no elige opciones por ti.
{
  const p = await open('2');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(900);
  for (let i = 0; i < 14; i++) {
    await p.keyboard.down('Enter');
    await p.waitForTimeout(33);
  }
  await p.keyboard.up('Enter');
  await p.waitForTimeout(200);
  const t = await texts(p);
  // La primera pulsación es real y puede elegir una opción; las repeticiones no pueden elegir otra.
  const off = t.filter((x) => x.startsWith('Descartada')).length;
  checks['Enter mantenido elige como mucho una opción'] =
    off <= 1 && t.some((x) => /Alarma: [01] de 3/.test(x));
  await p.close();
}
await browser.close();
const ok = Object.values(checks).every(Boolean) && errors.length === 0;
console.log(JSON.stringify({ checks, errors, ok }, null, 2));
process.exit(ok ? 0 : 1);
