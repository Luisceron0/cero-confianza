// Spike S1: sirve el build de producción con la CSP del SRS §5.3 y comprueba que Phaser 4 corre
// sin violaciones (sin unsafe-eval ni unsafe-inline). Uso: node csp-check.mjs [rutaChromium] [capturas]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const [exe, outDir = 'csp-out'] = process.argv.slice(2);
const root = fileURLToPath(new URL('./dist/', import.meta.url));
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self'",
  "connect-src 'self' https://*.execute-api.us-east-1.amazonaws.com",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url, 'http://x').pathname);
  const file = join(root, path === '/' || path === '\\' ? 'index.html' : path);
  if (!file.startsWith(normalize(root))) return res.writeHead(403).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
      'content-security-policy': CSP,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on(
  'console',
  (m) => m.type() !== 'log' && m.type() !== 'info' && problems.push(`${m.type()}: ${m.text()}`),
);
await page.addInitScript(() =>
  document.addEventListener('securitypolicyviolation', (e) =>
    console.error(`CSP ${e.violatedDirective} bloqueó ${e.blockedURI}`),
  ),
);
await page.goto(url);
await page.waitForTimeout(2500);
await page.keyboard.press('Enter');
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/csp-map.png` });
const prodHasGame = await page.evaluate(() => typeof window.game?.scene !== 'undefined');
const canvas = await page.evaluate(() => document.querySelectorAll('canvas').length);
await browser.close();
server.close();

const ok = problems.length === 0 && canvas === 1 && !prodHasGame;
console.log(
  JSON.stringify({ csp: CSP, canvas, windowGameExposedInProd: prodHasGame, problems, ok }, null, 2),
);
process.exit(ok ? 0 : 1);
