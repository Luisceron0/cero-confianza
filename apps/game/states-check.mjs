// Estados intermedios de los 5 niveles: abre TODAS las pistas, falla TODAS las opciones y acierta, y
// comprueba que ningún texto se pisa, que la pista deja los demás objetos a la vista y clicables, que el
// resultado, cada derrota posible y el menú se pueden manejar solo con toques, y que girar o cambiar
// el tamaño de la ventana no rompe nada. Uso: node states-check.mjs <urlDev> <chrome.exe> (ONLY=a05)
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const [url, exe] = process.argv.slice(2);
const IDS = ['a05', 'a01', 'a03', 'a02', 'a07'];
const problems = [];
const errors = [];
const count = { pistas: 0, fallos: 0, aciertos: 0, derrotas: 0, toques: 0, tamaños: 0 };
const browser = await chromium.launch({ headless: true, executablePath: exe });

const scene = (p) => p.evaluate(() => window.game.scene.getScenes(true)[0].sys.settings.key);
const waitScene = (p, key) =>
  p
    .waitForFunction((k) => window.game.scene.getScenes(true)[0]?.sys.settings.key === k, key, {
      timeout: 9000,
    })
    .then(() => true)
    .catch(() => false);
const dialog = (p) =>
  p.waitForSelector('[role=dialog]', { timeout: 9000 }).then(
    () => true,
    () => false,
  );

const audit = async (p, where) => {
  const out = await p.evaluate(() => {
    const sc = window.game.scene.getScenes(true)[0];
    const seen = sc.children.list.filter((o) => o.visible && o.alpha > 0.05);
    const ts = seen.filter((o) => o.type === 'Text' && o.text.trim() && o.depth < 55);
    const rects = seen.filter(
      (o) => o.type === 'Rectangle' && o.width > 60 && o.height > 30 && o.height < 300,
    );
    const b = (o) => o.getBounds();
    const over = (a, c) =>
      Math.min(a.right, c.right) - Math.max(a.x, c.x) > 3 &&
      Math.min(a.bottom, c.bottom) - Math.max(a.y, c.y) > 3;
    const n = (t) => `"${t.text.slice(0, 40)}"`;
    const res = [];
    ts.forEach((t, i) => {
      const r = b(t);
      if (parseFloat(t.style.fontSize) < 18) res.push(`letra menor de 18 px ${n(t)}`);
      if (r.x < -1 || r.y < -1 || r.right > 1281 || r.bottom > 721)
        res.push(`fuera de pantalla ${n(t)}`);
      for (const u of ts.slice(i + 1)) if (over(r, b(u))) res.push(`se pisan ${n(t)} y ${n(u)}`);
      for (const c of rects) {
        const k = b(c);
        const inside =
          r.centerX >= k.x && r.centerX <= k.right && r.centerY >= k.y && r.centerY <= k.bottom;
        if (
          inside &&
          (r.x < k.x - 1 || r.right > k.right + 1 || r.y < k.y - 1 || r.bottom > k.bottom + 1)
        )
          res.push(`se sale de su caja ${n(t)}`);
        if (!inside && over(r, k)) res.push(`encima de otra caja ${n(t)}`);
      }
    });
    // Los personajes grandes tampoco pueden quedar debajo de un texto (170 px de alto a escala 2).
    for (const h of seen.filter((o) => o.type === 'Container' && o.scaleX === 2)) {
      const k = { x: h.x - 85, right: h.x + 85, y: h.y - 165, bottom: h.y };
      for (const t of ts) if (over(b(t), k)) res.push(`texto sobre el personaje ${n(t)}`);
    }
    return res;
  });
  for (const o of out) problems.push(`${where}: ${o}`);
};

/** Punto de pantalla de un texto (por su inicio) o de un objeto del escenario. */
const point = (p, { text, spot }) =>
  p.evaluate(
    ({ text, spot }) => {
      const sc = window.game.scene.getScenes(true)[0];
      const c = window.game.canvas.getBoundingClientRect();
      let r;
      if (spot) r = sc.stage.spotBounds(spot);
      else {
        const t = sc.children.list.find((o) => o.type === 'Text' && o.text.startsWith(text));
        if (!t) return null;
        const g = t.getBounds();
        r = { x: g.x, y: g.y, w: g.width, h: g.height };
      }
      return {
        x: c.left + ((r.x + r.w / 2) / 1280) * c.width,
        y: c.top + ((r.y + r.h / 2) / 720) * c.height,
      };
    },
    { text, spot },
  );
const tap = async (p, what, where) => {
  const q = await point(p, what);
  if (!q) return void problems.push(`${where}: no existe ${JSON.stringify(what)}`);
  count.toques++;
  await p.touchscreen.tap(q.x, q.y);
  await p.waitForTimeout(250);
};
const strikes0 = (p) =>
  p.evaluate(async () => {
    const s = (await import('/src/session.ts')).getSession();
    s.state = { ...s.state, strikes: 0 };
  });
const pendingInfo = (p) =>
  p.evaluate(async () => {
    const s = (await import('/src/session.ts')).getSession();
    return { ...s.state.pending, phase: s.state.phase };
  });

const open = async (w = 1280, h = 720) => {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    hasTouch: true,
    isMobile: w < 1000,
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  // Con NOFONT la fuente se bloquea a propósito: ese fallo de carga es el esperado.
  const expected = (t) => process.env.NOFONT && t.includes('ERR_FAILED');
  p.on('console', (m) => m.type() === 'error' && !expected(m.text()) && errors.push(m.text()));
  if (process.env.NOFONT) await p.route(/\.woff2?$/, (r) => r.abort());
  await p.goto(url);
  await p.waitForFunction(() => window.game?.isRunning);
  await p.waitForTimeout(600);
  return p;
};

for (const id of IDS.filter((i) => !process.env.ONLY || process.env.ONLY === i)) {
  const level = JSON.parse(readFileSync(`../../levels/${id}.json`, 'utf8'));
  // Todo con toques, en un teléfono horizontal.
  const p = await open(844, 390);
  await audit(p, `${id} menú`);
  await tap(p, { text: level.owaspCategory }, `${id} menú`);
  if (!(await waitScene(p, 'map'))) problems.push(`${id}: el toque en el menú no abre el caso`);
  for (let g = 0; g < 30 && (await scene(p)) !== 'result'; g++) {
    await p.waitForTimeout(400);
    await audit(p, `${id} mapa ${g}`);
    await p.touchscreen.tap(400, 200);
    if (!(await waitScene(p, 'encounter'))) {
      problems.push(`${id}: el mapa no responde al toque`);
      break;
    }
    await p.waitForTimeout(400);
    const info = await pendingInfo(p);
    const enc = level.encounters.find((e) => e.id === info.refId);
    const fix = level.fixes.find((f) => f.id === info.refId);
    const at = `${id}/${info.refId}`;
    await audit(p, `${at} inicio`);
    for (const c of enc?.cards ?? []) {
      await tap(p, { spot: c.spots[0] }, at);
      count.pistas++;
      const r = await p.evaluate(() => {
        const sc = window.game.scene.getScenes(true)[0];
        return {
          text: sc.narration.text,
          index: sc.bubble?.index,
          focus: sc.list.focused(),
          bottom: sc.narration.getBounds().bottom,
        };
      });
      if (r.text !== `Examinas: ${c.inspect}` || r.index !== info.order.indexOf(c.id))
        problems.push(`${at}/${c.id}: con otra pista abierta, tocar el objeto no muestra la suya`);
      if (r.bottom > 480 + 60) problems.push(`${at}/${c.id}: pista demasiado larga`);
      await audit(p, `${at} pista ${c.id}`);
    }
    const opts = enc ? enc.cards : fix.options;
    const ok = (o) => (enc ? o.effect.kind === 'breach' : o.correct);
    for (const o of opts.filter((x) => !ok(x))) {
      await strikes0(p);
      if (enc) {
        await tap(p, { spot: o.spots[0] }, at);
        await tap(p, { text: 'Probar aquí' }, at);
      } else await tap(p, { text: o.label }, at);
      count.fallos++;
      await p.waitForTimeout(150);
      const t = await p.evaluate(() => window.game.scene.getScenes(true)[0].narration.text);
      if (!/^(Pista|Ese arreglo no la detiene): /.test(t))
        problems.push(`${at}/${o.id}: no explica el fallo`);
      await p.waitForTimeout(900);
      await audit(p, `${at} fallo ${o.id}`);
    }
    await strikes0(p);
    const good = opts.find(ok);
    if (enc) {
      await tap(p, { spot: good.spots[0] }, at);
      await tap(p, { text: 'Probar aquí' }, at);
    } else await tap(p, { text: good.label }, at);
    count.aciertos++;
    await audit(p, `${at} acierto`);
    if (!(await dialog(p))) {
      problems.push(`${at}: no abrió el panel`);
      break;
    }
    await p.waitForTimeout(400);
    await p.tap('[role=dialog] button.primary');
    await p.waitForTimeout(700);
  }
  if ((await scene(p)) === 'result') {
    await audit(p, `${id} resultado`);
    await tap(p, { text: 'Enter: jugar de nuevo' }, `${id} resultado`);
    if (!(await waitScene(p, 'map')))
      problems.push(`${id}: no se puede volver a jugar con un toque`);
  } else problems.push(`${id}: no llegó al resultado con toques`);

  // Cada derrota posible: ataque y defensa, en todas las habitaciones.
  for (const n of level.nodes
    .flatMap((x) => [x.encounterId && [x.id, 'attack'], x.fixId && [x.id, 'defense']])
    .filter(Boolean)) {
    await p.evaluate(async ([nodeId, lostIn]) => {
      const s = (await import('/src/session.ts')).getSession();
      s.state = { ...s.state, phase: 'lost', lostIn, nodeId };
      window.game.scene.getScenes(true)[0].scene.start('lost');
    }, n);
    await waitScene(p, 'lost');
    await p.waitForTimeout(400);
    await audit(p, `${id} derrota ${n.join(' ')}`);
    count.derrotas++;
  }
  await tap(p, { text: 'Enter: intentarlo' }, `${id} derrota`);
  if (!(await waitScene(p, 'map'))) problems.push(`${id}: no se puede reintentar con un toque`);
  await p.evaluate(() => window.game.scene.getScenes(true)[0].scene.start('lost'));
  await waitScene(p, 'lost');
  await p.waitForTimeout(400);
  await tap(p, { text: 'Esc: volver' }, `${id} derrota`);
  if (!(await waitScene(p, 'menu')))
    problems.push(`${id}: no se puede volver al menú con un toque`);
  await p.context().close();

  // Girar y cambiar el tamaño a mitad de la partida: el lienzo cabe y los objetos siguen donde se tocan.
  const q = await open(844, 390);
  await tap(q, { text: level.owaspCategory }, id);
  await waitScene(q, 'map');
  await q.waitForTimeout(400);
  await q.touchscreen.tap(400, 200);
  await waitScene(q, 'encounter');
  const card = level.encounters[0].cards[0];
  for (const [w, h] of [
    [390, 844],
    [844, 390],
    [1280, 720],
    [667, 375],
    [360, 640],
    [2560, 1080],
  ]) {
    await q.setViewportSize({ width: w, height: h });
    await q.waitForTimeout(900);
    count.tamaños++;
    const c = await q.evaluate(() => {
      const r = window.game.canvas.getBoundingClientRect();
      return {
        l: r.left,
        t: r.top,
        r: innerWidth - r.right,
        b: innerHeight - r.bottom,
        sw: document.documentElement.scrollWidth - innerWidth,
      };
    });
    if (c.l < -1 || c.t < -1 || c.r < -1 || c.b < -1 || c.sw > 1)
      problems.push(`${id} ${w}x${h}: el lienzo no cabe ${JSON.stringify(c)}`);
    if (Math.min(Math.abs(c.l) + Math.abs(c.r), Math.abs(c.t) + Math.abs(c.b)) > 3)
      problems.push(`${id} ${w}x${h}: el lienzo no aprovecha la ventana ${JSON.stringify(c)}`);
    await tap(q, { spot: card.spots[0] }, `${id} ${w}x${h}`);
    const t = await q.evaluate(() => window.game.scene.getScenes(true)[0].narration.text);
    if (t !== `Examinas: ${card.inspect}`)
      problems.push(`${id} ${w}x${h}: el toque no cae en el objeto`);
  }
  await q.context().close();
}

// Opciones del menú con el dedo.
const m = await open(844, 390);
const label = (s) =>
  m.evaluate(
    (s) =>
      window.game.scene.getScenes(true)[0].children.list.find((o) => o.text?.startsWith(s))?.text,
    s,
  );
for (const s of ['[S]', '[F]']) {
  const before = await label(s);
  await tap(m, { text: s }, 'menú');
  if ((await label(s)) === before) problems.push(`menú: ${s} no responde al toque`);
  await audit(m, `menú ${s}`);
}
const a = await point(m, { text: '[A]' });
await m.mouse.click(a.x, a.y);
if (!(await dialog(m))) problems.push('menú: [A] no responde');
else if (!(await m.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))))
  problems.push('menú: el panel abierto con un clic no se queda con el foco');
await browser.close();
const uniq = [...new Set(problems)];
const ok = !uniq.length && !errors.length && count.toques > 0;
console.log(JSON.stringify({ count, problems: uniq, errors: [...new Set(errors)], ok }, null, 2));
process.exit(ok ? 0 : 1);
