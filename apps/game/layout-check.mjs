// Maquetación: ningún texto del lienzo se pisa con otro ni se sale de su tarjeta o de la pantalla, y el
// panel HTML cabe en la ventana con sus botones a la vista, en varios tamaños de pantalla.
// Uso: node layout-check.mjs <url> <chrome.exe>   (ONLY=a05 para un nivel; VP=390x844 para un tamaño)
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const [url, exe] = process.argv.slice(2);
const only = process.env.ONLY;
const VPS = (
  process.env.VP
    ? [process.env.VP]
    : ['1280x720', '1024x600', '844x390', '390x844', '360x640', '2560x1080']
).map((v) => v.split('x').map(Number));
const lv = (id) => JSON.parse(readFileSync(`../../levels/${id}.json`, 'utf8'));
const problems = [];
const browser = await chromium.launch({ headless: true, executablePath: exe });

const scene = (p) => p.evaluate(() => window.game.scene.getScenes(true)[0].sys.settings.key);
const texts = (p) =>
  p.evaluate(() =>
    window.game.scene
      .getScenes(true)[0]
      .children.list.filter((o) => o.type === 'Text' && o.visible && o.text)
      .map((o) => o.text),
  );

/** Choques entre textos y cajas del lienzo, en coordenadas lógicas (1280x720). */
const canvasProblems = (p, where) =>
  p.evaluate((where) => {
    const sc = window.game.scene.getScenes(true)[0];
    const R = 1.5;
    const all = sc.children.list.filter((o) => o.visible && o.alpha > 0.05);
    const ts = all.filter((o) => o.type === 'Text' && o.text && o.depth < 55);
    const rects = all.filter(
      (o) => o.type === 'Rectangle' && o.width > 60 && o.height > 30 && o.height < 300,
    );
    const box = (o) => {
      const b = o.getBounds();
      return { x: b.x, y: b.y, r: b.right, b: b.bottom };
    };
    const hit = (a, b) =>
      Math.min(a.r, b.r) - Math.max(a.x, b.x) > 3 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > 3;
    const out = [];
    for (const t of ts) {
      const b = box(t);
      if (b.x < -1 || b.y < -1 || b.r > 1281 || b.b > 721)
        out.push(`${where}: fuera de pantalla: "${t.text.slice(0, 30)}"`);
    }
    for (let i = 0; i < ts.length; i++)
      for (let j = i + 1; j < ts.length; j++)
        if (hit(box(ts[i]), box(ts[j])))
          out.push(
            `${where}: se pisan "${ts[i].text.slice(0, 28)}" y "${ts[j].text.slice(0, 28)}"`,
          );
    for (const t of ts) {
      const tb = box(t);
      const cx = (tb.x + tb.r) / 2,
        cy = (tb.y + tb.b) / 2;
      for (const r of rects) {
        const rb = box(r);
        const inside = cx >= rb.x && cx <= rb.r && cy >= rb.y && cy <= rb.b;
        if (inside && (tb.x < rb.x - 1 || tb.r > rb.r + 1 || tb.y < rb.y - 1 || tb.b > rb.b + 1))
          out.push(`${where}: texto se sale de su caja: "${t.text.slice(0, 30)}"`);
        if (!inside && hit(tb, rb))
          out.push(`${where}: texto sobre otra caja: "${t.text.slice(0, 30)}"`);
      }
    }
    void R;
    return out;
  }, where);

/** El panel cabe en la ventana y su botón principal se ve sin desplazarse. */
const panelProblems = (p, where) =>
  p.evaluate((where) => {
    const d = document.querySelector('[role=dialog]');
    if (!d) return [`${where}: no hay panel`];
    const out = [];
    const r = d.getBoundingClientRect();
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
      out.push(
        `${where}: el panel se sale de la ventana (${Math.round(r.width)}x${Math.round(r.height)} en ${innerWidth}x${innerHeight})`,
      );
    if (d.scrollWidth > d.clientWidth + 1)
      out.push(`${where}: el panel tiene desplazamiento horizontal`);
    const btn = d.querySelector('button.primary') ?? d.querySelector('button');
    if (btn) {
      const b = btn.getBoundingClientRect();
      if (b.bottom > innerHeight + 1 || b.top < -1)
        out.push(`${where}: el botón principal no se ve sin desplazarse`);
    }
    const sr = document.querySelector('.overlay')?.getBoundingClientRect();
    void sr;
    return out;
  }, where);

const dialogOpen = (p) =>
  p
    .waitForFunction(() => !!document.querySelector('[role=dialog]'), null, { timeout: 9000 })
    .then(() => true)
    .catch(() => false);

for (const [w, h] of VPS) {
  for (const [key, id] of [
    ['1', 'a05'],
    ['2', 'a01'],
    ['3', 'a03'],
    ['4', 'a02'],
    ['5', 'a07'],
  ].filter(([, i]) => !only || only === i)) {
    const level = lv(id);
    const p = await browser.newPage({ viewport: { width: w, height: h } });
    // NOFONT=1: simula que la tipografía no carga y se usa la del sistema (otro ancho de letra).
    if (process.env.NOFONT) await p.route(/\.woff2?$/, (r) => r.abort());
    const tag = `${id}@${w}x${h}`;
    await p.goto(url);
    await p.waitForFunction(() => window.game?.isRunning);
    await p.waitForTimeout(600);
    if (key === '1' && w === 1280 && h === 720)
      problems.push(...(await canvasProblems(p, `${tag} menú`)));
    await p.keyboard.press(key);
    await p.waitForTimeout(700);
    const first = w === 1280 && h === 720;
    for (let g = 0; g < 40; g++) {
      const s = await scene(p);
      if (s === 'result') break;
      if (s === 'map') {
        if (first) problems.push(...(await canvasProblems(p, `${tag} mapa`)));
        await p.waitForTimeout(300);
        await p.keyboard.press('Enter');
        await p.waitForTimeout(800);
        continue;
      }
      if (s !== 'encounter') {
        await p.waitForTimeout(300);
        continue;
      }
      const t = await texts(p);
      const enc = level.encounters.find(
        (e) => t.includes(e.defenseName) && e.cards.some((c) => t.includes(c.label)),
      );
      const fix = enc
        ? undefined
        : level.fixes.find((f) => f.options.some((o) => t.includes(o.label)));
      if (first) problems.push(...(await canvasProblems(p, `${tag} ${enc?.id ?? fix?.id}`)));
      const list = enc ? enc.cards : fix.options;
      const shown = t.filter((x) => list.some((c) => c.label === x));
      const good = enc
        ? enc.cards.find((c) => c.effect.kind === 'breach')
        : fix.options.find((o) => o.correct);
      await p.keyboard.press(String(shown.indexOf(good.label) + 1));
      if (!(await dialogOpen(p))) {
        problems.push(`${tag}: no abrió el panel`);
        break;
      }
      await p.waitForTimeout(400);
      problems.push(...(await panelProblems(p, `${tag} panel ${enc?.id ?? fix?.id}`)));
      await p.keyboard.press('Escape');
      await p.waitForTimeout(500);
    }
    await p.close();
  }
}
await browser.close();
const uniq = [...new Set(problems)];
console.log(JSON.stringify({ problems: uniq, ok: uniq.length === 0 }, null, 2));
process.exit(uniq.length ? 1 : 0);
