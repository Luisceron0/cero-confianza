// OJO: escribe 3 puntajes reales con alias Live_* en el ranking; borrarlos de DynamoDB después (ver docs locales).
// Prueba de integración contra la API DESPLEGADA (no corre en CI). Uso: API_URL=https://... npm run live -w @cero-confianza/api
import { score } from '@cero-confianza/core';
import { honestMoves } from './test-helpers.js';

const base = process.env['API_URL'];
if (!base) throw new Error('Falta API_URL');
interface Json {
  seed: number;
  token: string;
  score: number;
  error?: { code: string };
  some: (f: (r: { alias: string; score: number }) => boolean) => boolean;
}
const call = async (method: string, path: string, body?: unknown) => {
  const r = await fetch(base + path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const text = await r.text();
  return { status: r.status, json: text ? JSON.parse(text) : undefined } as {
    status: number;
    json: Json;
  };
};

const results: { name: string; ok: boolean; detail?: string }[] = [];
const check = (name: string, ok: boolean, detail?: string) =>
  results.push({ name, ok, ...(detail ? { detail } : {}) });

for (const levelId of ['a05', 'a01', 'a03']) {
  const s = await call('POST', '/sessions', { levelId });
  check(`${levelId}: sesión`, s.status === 200);
  const moves = honestMoves(levelId, s.json.seed, 1);
  const local = score(s.json.seed, moves, levelId);
  const alias = `Live_${levelId}`;
  // Puntaje falsificado con jugadas válidas: el servidor guarda el suyo.
  const [a, b] = await Promise.all([
    call('POST', '/scores', { token: s.json.token, alias, score: 999999, moves }),
    call('POST', '/scores', { token: s.json.token, alias, score: 999999, moves }),
  ]);
  const statuses = [a.status, b.status].sort();
  check(
    `${levelId}: dos envíos en paralelo → 200 y 409`,
    statuses[0] === 200 && statuses[1] === 409,
    String(statuses),
  );
  const won = a.status === 200 ? a : b;
  check(
    `${levelId}: puntaje del servidor = rejuego local (${local.score}), no el falsificado`,
    won.json.score === local.score,
    String(won.json.score),
  );
  const lb = await call('GET', `/leaderboard/${levelId}`);
  check(
    `${levelId}: ranking contiene el alias con el puntaje del servidor`,
    lb.json.some((r) => r.alias === alias && r.score === local.score),
  );
}

const s = await call('POST', '/sessions', { levelId: 'a05' });
const bad = await call('POST', '/scores', {
  token: s.json.token + 'x',
  alias: 'Luis_01',
  moves: [],
});
check('token alterado → 401', bad.status === 401);
const big = await call('POST', '/scores', {
  token: s.json.token,
  alias: 'Luis_01',
  moves: Array(501).fill({ kind: 'card', id: 'x' }),
});
check('501 jugadas → 413', big.status === 413, String(big.status));
const alias = await call('POST', '/scores', {
  token: s.json.token,
  alias: '<b>x</b>',
  moves: honestMoves('a05', s.json.seed),
});
check('alias con HTML → 400', alias.status === 400);
const q = await call('POST', '/ask', {
  token: s.json.token,
  nodeId: 'registro',
  question: 'x'.repeat(301),
});
check('pregunta de 301 caracteres → 400', q.status === 400);
const miss = await call('GET', '/nada');
// Sin ruta $default, el 404 lo da API Gateway con su propio cuerpo; la forma única aplica a las respuestas de la Lambda.
check('ruta desconocida → 404', miss.status === 404);

for (const r of results)
  console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${r.name}${r.detail ? ` [${r.detail}]` : ''}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `LIVE-CHECK FALLÓ: ${failed}` : `LIVE-CHECK OK (${results.length})`);
process.exit(failed ? 1 : 0);
