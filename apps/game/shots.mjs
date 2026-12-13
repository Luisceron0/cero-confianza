// Capturas de revisión visual (dev). Uso: node shots.mjs <url> <chromium> <carpeta> [nivel]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [url, exe, out, level = '1'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, executablePath: exe });
const p = await b.newPage({
  viewport: { width: 1280, height: 720 },
  reducedMotion: process.env.REDUCED ? 'reduce' : 'no-preference',
});
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
const scene = () => p.evaluate(() => window.game.scene.getScenes(true)[0]?.sys.settings.key);
// Índice de una opción correcta/incorrecta según el estado expuesto en dev por la propia escena.
await p.goto(url);
await p.waitForFunction(() => window.game?.isRunning);
await p.waitForTimeout(700);
await shot('00-menu');
await p.keyboard.press(level);
let n = 0;
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(800);
  const s = await scene();
  if (s === 'result') break;
  if (s === 'map') {
    await shot(`${String(++n).padStart(2, '0')}-map`);
    await p.keyboard.press('Enter');
  } else if (s === 'encounter') {
    if (await p.$('[role=dialog]')) {
      await p.keyboard.press('Enter');
      continue;
    }
    const id = String(++n).padStart(2, '0');
    await shot(`${id}-enc`);
    for (const k of ['1', '2', '3', '4']) {
      await p.keyboard.press(k);
      for (const t of [450, 450, 450]) {
        await p.waitForTimeout(t);
        await shot(`${id}-enc-k${k}-${t === 450 ? Date.now() % 100000 : t}`);
      }
      await p.waitForTimeout(1500);
      if (await p.$('[role=dialog]')) {
        await shot(`${id}-panel`);
        await p.keyboard.press('Enter');
        break;
      }
    }
  }
}
await p.waitForTimeout(900);
await shot('99-final');
console.log(await scene(), JSON.stringify(errs));
await b.close();
