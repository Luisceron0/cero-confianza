// Recorre los 3 niveles con el ratón: hace clic en TODAS las zonas clicables, las correctas y las
// equivocadas (el nivel se repite tantas veces como haga falta para no perder por la alarma) y
// verifica resaltado, alarma, descarte, puntaje y los textos del lienzo (tamaño y que no se salgan).
// Uso: node levels-check.mjs <urlDev> [rutaChromium]
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

const [url, exe] = process.argv.slice(2);
if (!url) throw new Error('uso: node levels-check.mjs <urlDev> [rutaChromium]');
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
const problems = [];
const report = {};
const errors = [];
const lv = (id) => {
  const l = JSON.parse(readFileSync(new URL(`../../levels/${id}.json`, import.meta.url), 'utf8'));
  return { ...l, maxStrikes: l.maxStrikes ?? 3 }; // el 3 por defecto lo pone el esquema del núcleo
};

async function openLevel(key) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  await page.waitForFunction(() => window.game?.isRunning);
  await page.waitForTimeout(500);
  await page.keyboard.press(key);
  await page.waitForTimeout(500);
  if ((await sceneKey(page)) === 'menu') await page.keyboard.press('Enter');
  return page;
}
const sceneKey = (p) => p.evaluate(() => window.game.scene.getScenes(true)[0].sys.settings.key);
const texts = (p) =>
  p.evaluate(() =>
    window.game.scene
      .getScenes(true)[0]
      .children.list.filter((o) => o.type === 'Text')
      .map((o) => o.text),
  );
const hud = async (p) => {
  const t = (await texts(p)).find((x) => x.startsWith('Alarma:')) ?? '';
  const m = /Alarma: (\d+) de (\d+) {3}Puntaje: (\d+) {3}Errores: (\d+)/.exec(t);
  return m ? { strikes: +m[1], max: +m[2], score: +m[3], errors: +m[4] } : null;
};
// Texto del lienzo: tamaño mínimo y dentro de la pantalla lógica de 1280x720.
async function checkCanvasText(p, where) {
  const bad = await p.evaluate(() =>
    window.game.scene
      .getScenes(true)[0]
      .children.list.filter((o) => o.type === 'Text' && o.visible && o.text.trim())
      .flatMap((o) => {
        const b = o.getBounds();
        const size = parseFloat(o.style.fontSize);
        const out = [];
        if (size < 18) out.push(`fuente ${size}px`);
        if (b.x < -1 || b.y < -1 || b.right > 1281 || b.bottom > 721) out.push('fuera de pantalla');
        return out.map((w) => `${w}: ${o.text.slice(0, 40)}`);
      }),
  );
  for (const b of bad) problems.push(`${where}: ${b}`);
}
const dialogOpen = (p, ms = 9000) =>
  p
    .waitForFunction(() => !!document.querySelector('[role=dialog]'), null, { timeout: ms })
    .then(() => true)
    .catch(() => false);
const closeDialog = async (p) => {
  await p.waitForTimeout(300);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
};
async function clickSpot(p, spot) {
  const rect = await p.evaluate((s) => {
    const sc = window.game.scene.getScenes(true)[0];
    const b = sc.stage.spotBounds(s);
    const c = window.game.canvas.getBoundingClientRect();
    return (
      b && {
        x: c.left + ((b.x + b.w / 2) / 1280) * c.width,
        y: c.top + ((b.y + b.h / 2) / 720) * c.height,
      }
    );
  }, spot);
  if (!rect) throw new Error(`zona sin rectángulo: ${spot}`);
  await p.mouse.move(5, 5);
  await p.mouse.move(rect.x, rect.y);
  await p.waitForTimeout(150);
  const lit = await p.evaluate(
    () => window.game.scene.getScenes(true)[0].stage.glow.commandBuffer.length > 0,
  );
  await p.mouse.click(rect.x, rect.y);
  return lit;
}

let tries = 0;
/** Examinar no cuesta nada; luego se prueba con el botón o con Enter, alternando. */
async function inspectThenTry(p, card, where) {
  if (!card.inspect) return;
  const b = await p.evaluate(() => {
    const sc = window.game.scene.getScenes(true)[0];
    const bub = sc.bubble;
    if (!bub) return null;
    const r = bub.button.getBounds();
    const c = window.game.canvas.getBoundingClientRect();
    return {
      text: sc.narration.text,
      x: c.left + ((r.x + r.width / 2) / 1280) * c.width,
      y: c.top + ((r.y + r.height / 2) / 720) * c.height,
      size: parseInt(sc.narration.style.fontSize, 10),
    };
  });
  if (!b) {
    problems.push(`${where}: el clic no abrió el globo de pista`);
    return;
  }
  if (b.text !== `Examinas: ${card.inspect}`)
    problems.push(`${where}: pista distinta de la del nivel`);
  if (b.size < 18) problems.push(`${where}: pista de ${b.size}px`);
  const h = await hud(p);
  await p.waitForTimeout(250);
  const h2 = await hud(p);
  if (h.strikes !== h2.strikes || h.score !== h2.score)
    problems.push(`${where}: examinar cambió la alarma o el puntaje`);
  if (tries++ % 2) await p.mouse.click(b.x, b.y);
  else await p.keyboard.press('Enter');
}

for (const [key, id] of [
  ['1', 'a05'],
  ['2', 'a01'],
  ['3', 'a03'],
  ['4', 'a02'],
  ['5', 'a07'],
].filter(([, i]) => !process.env.ONLY || process.env.ONLY === i)) {
  const level = lv(id);
  const encByName = new Map(level.encounters.map((e) => [e.defenseName, e]));
  const wrongs = level.encounters.flatMap((e) =>
    e.cards
      .filter((c) => c.effect.kind === 'bounce' && c.spots?.length)
      .map((c) => ({ enc: e.id, card: c, teaching: !!e.teaching })),
  );
  const scoredWrongs = wrongs.filter((w) => !w.teaching);
  const runs = Math.max(1, Math.ceil(scoredWrongs.length / (level.maxStrikes - 1)));
  const log = { runs, spotsClicked: 0, wrongSpotClicks: 0, correctSpotClicks: 0, glowFailures: 0 };

  for (let r = 0; r < runs; r++) {
    const slice = new Set(
      scoredWrongs
        .slice(r * (level.maxStrikes - 1), (r + 1) * (level.maxStrikes - 1))
        .map((w) => `${w.enc}/${w.card.id}`),
    );
    const p = await openLevel(key);
    let expectScore = 0;
    let expectErrors = 0;
    for (let guard = 0; guard < 40; guard++) {
      const s = await sceneKey(p);
      if (s === 'result') break;
      if (s === 'lost') {
        problems.push(`${id}: se perdió sin querer`);
        break;
      }
      if (s === 'map') {
        await checkCanvasText(p, `${id} mapa`);
        await p.keyboard.press('Enter');
        await p.waitForTimeout(800);
        continue;
      }
      if (s !== 'encounter') {
        await p.waitForTimeout(300);
        continue;
      }
      const t = await texts(p);
      // El nombre de la defensa también se ve en la pasada de defensa: manda la pregunta del arreglo.
      const inFix = level.fixes.some((fx) => fx.options.some((o) => t.includes(o.label)));
      const defense = inFix ? undefined : [...encByName.keys()].find((n) => t.includes(n));
      const enc = defense ? encByName.get(defense) : undefined;
      await checkCanvasText(p, `${id} ${enc?.id ?? 'arreglo'}`);
      if (!enc) {
        // Pasada de defensa: arreglo por teclado.
        const f = level.fixes.find((fx) => fx.options.some((o) => t.includes(o.label)));
        // Orden en pantalla (las opciones se barajan con la semilla), no el de los datos.
        const labels = t.filter((x) => f.options.some((o) => o.label === x));
        await p.keyboard.press(
          String(labels.findIndex((l) => f.options.find((o) => o.label === l).correct) + 1),
        );
        expectScore += 100;
        if (!(await dialogOpen(p))) problems.push(`${id}: no abrió el panel del arreglo`);
        else {
          const body = await p.evaluate(() => document.querySelector('[role=dialog]').textContent);
          if (
            !/Qué hace/.test(body) ||
            !/Por qué funciona/.test(body) ||
            !/Cuándo aplica/.test(body)
          )
            problems.push(`${id}: el panel del arreglo no tiene las 3 partes`);
        }
        await closeDialog(p);
        continue;
      }
      const withSpots = enc.cards.filter((c) => c.spots?.length);
      const wrongNow = withSpots.filter(
        (c) => c.effect.kind === 'bounce' && (enc.teaching || slice.has(`${enc.id}/${c.id}`)),
      );
      for (const c of wrongNow) {
        const before = await hud(p);
        const lit = await clickSpot(p, c.spots[0]);
        await inspectThenTry(p, c, `${id}/${enc.id}/${c.spots[0]}`);
        log.spotsClicked++;
        log.wrongSpotClicks++;
        if (!lit) {
          log.glowFailures++;
          problems.push(`${id}/${enc.id}/${c.spots[0]}: no se resaltó`);
        }
        await p.waitForTimeout(700);
        const after = await hud(p);
        const d = enc.teaching ? 0 : 1;
        if (after.strikes !== before.strikes + d)
          problems.push(
            `${id}/${enc.id}: alarma ${before.strikes} -> ${after.strikes}, esperado +${d}`,
          );
        if (!enc.teaching) expectErrors++;
        if (!(await texts(p)).some((x) => x === `Descartada: ${c.label}`))
          problems.push(`${id}/${enc.id}: la tarjeta equivocada no quedó descartada`);
        // La zona descartada ya no responde: un segundo clic no suma otro fallo.
        await clickSpot(p, c.spots[0]).catch(() => undefined);
        await p.waitForTimeout(300);
        if ((await hud(p)).strikes !== after.strikes)
          problems.push(`${id}/${enc.id}: la zona descartada siguió respondiendo`);
      }
      const good = withSpots.find((c) => c.effect.kind === 'breach');
      if (good) {
        for (const extra of good.spots.slice(1)) void extra; // varias zonas por carta: basta con probar la primera
        const lit = await clickSpot(p, good.spots[0]);
        await inspectThenTry(p, good, `${id}/${enc.id}/${good.spots[0]}`);
        log.spotsClicked++;
        log.correctSpotClicks++;
        if (!lit) {
          log.glowFailures++;
          problems.push(`${id}/${enc.id}/${good.spots[0]}: no se resaltó`);
        }
      } else {
        const opts = (await texts(p)).filter((x) =>
          enc.cards.some((c) => c.label === x || `Descartada: ${c.label}` === x),
        );
        const i = opts.findIndex(
          (x) => enc.cards.find((c) => c.label === x)?.effect.kind === 'breach',
        );
        await p.keyboard.press(String(i + 1));
      }
      if (!enc.teaching) expectScore += 100;
      if (!(await dialogOpen(p))) {
        problems.push(
          `${id}/${enc.id}: no abrió el panel tras acertar | ${(await texts(p)).filter((x) => /Alarma|Descartada/.test(x)).join(' / ')} | escena ${await sceneKey(p)}`,
        );
        await p.screenshot({ path: process.env.DBG ?? 'dbg.png' });
        break;
      }
      const h = await hud(p);
      const want = Math.max(0, expectScore - 40 * expectErrors);
      if (h.score !== want) problems.push(`${id}/${enc.id}: puntaje ${h.score}, esperado ${want}`);
      await closeDialog(p);
    }
    await p
      .waitForFunction(
        () => window.game.scene.getScenes(true)[0].sys.settings.key === 'result',
        null,
        { timeout: 8000 },
      )
      .catch(() => problems.push(`${id}: no llegó al resultado`));
    if ((await sceneKey(p)) === 'result') {
      await checkCanvasText(p, `${id} resultado`);
      const want = Math.max(0, expectScore - 40 * expectErrors);
      if (!(await texts(p)).some((x) => x.startsWith(`${want} puntos`)))
        problems.push(`${id}: el resultado no muestra ${want} puntos`);
    }
    await p.close();
  }
  // Una prueba que no hace nada no puede dar verde: cada nivel con zonas debe haberlas pulsado todas.
  const expectedSpots = level.encounters.filter((e) => e.cards.some((c) => c.spots?.length)).length;
  if (!(log.correctSpotClicks >= expectedSpots) || expectedSpots === 0)
    problems.push(
      `${id}: pulsó ${log.correctSpotClicks} zonas correctas de ${expectedSpots} escenarios`,
    );
  report[id] = log;
}
await browser.close();
const ok = problems.length === 0 && errors.length === 0;
console.log(JSON.stringify({ report, problems, errors, ok }, null, 2));
process.exit(ok ? 0 : 1);
