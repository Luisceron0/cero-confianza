// e2e contra el sitio DESPLEGADO (CloudFront): sin errores/violaciones de CSP, el juego llama a su API
// (CORS ok) y la CSP bloquea cualquier otro host. Uso: node live-e2e.mjs <urlSitio> <hostApi> [rutaChromium]
import { chromium } from 'playwright-core';

const [site, apiHost, exe] = process.argv.slice(2);
if (!site || !apiHost)
  throw new Error('uso: node live-e2e.mjs <urlSitio> <hostApi> [rutaChromium]');
const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
const apiCalls = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
page.on('response', (r) => {
  if (r.url().includes(apiHost))
    apiCalls.push(`${r.request().method()} ${new URL(r.url()).pathname} ${r.status()}`);
});
await page.addInitScript(() => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) =>
    window.__csp.push(e.violatedDirective + ' ' + e.blockedURI),
  );
});
const resp = await page.goto(site);
const h = resp.headers();
await page.waitForSelector('canvas', { timeout: 20000 });
await page.waitForTimeout(800);
// Iniciar un nivel con el teclado: debe pedir una sesión a la API.
for (const k of ['Enter', 'Enter']) {
  await page.keyboard.press(k);
  await page.waitForTimeout(700);
}
await page.waitForTimeout(1500);
// Un host que NO es el nuestro debe quedar bloqueado por connect-src.
const otherHost = await page.evaluate(async () => {
  try {
    await fetch('https://zzzzzzzzzz.execute-api.us-east-2.amazonaws.com/sessions', {
      method: 'POST',
    });
    return 'permitido';
  } catch {
    return 'bloqueado';
  }
});
const csp = await page.evaluate(() => window.__csp);
const out = {
  status: resp.status(),
  cspHasExactApi: (h['content-security-policy'] ?? '').includes(
    `connect-src 'self' https://${apiHost};`,
  ),
  cspNoWildcard: !(h['content-security-policy'] ?? '').includes('*.execute-api'),
  hsts: !!h['strict-transport-security'],
  nosniff: h['x-content-type-options'] === 'nosniff',
  apiCalls,
  sessionRequested: apiCalls.some((c) => c.startsWith('POST /sessions 200')),
  otherHost,
  cspViolationsAfterBlockedFetch: csp.length,
  windowGameInProd: await page.evaluate(() => !!window.game?.scene),
  problems: problems.filter((p) => !/zzzzzzzzzz|Refused to connect|Failed to fetch/.test(p)),
};
out.ok =
  out.status === 200 &&
  out.cspHasExactApi &&
  out.cspNoWildcard &&
  out.hsts &&
  out.nosniff &&
  out.sessionRequested &&
  out.otherHost === 'bloqueado' &&
  !out.windowGameInProd &&
  out.problems.length === 0;
console.log(JSON.stringify(out, null, 2));
await browser.close();
process.exit(out.ok ? 0 : 1);
