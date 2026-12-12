import { describe, expect, it } from 'vitest';
import { handle, type Deps } from './handlers.js';
import { honestMoves, makeDeps } from './test-helpers.js';

// Pruebas de seguridad transversales (integración sobre handlers + memoria): abuso, no solo caminos felices.
const post = (path: string, body: unknown) => ({
  method: 'POST',
  path,
  body: typeof body === 'string' ? body : JSON.stringify(body),
});
const session = async (d: Deps, levelId = 'a05') =>
  (await handle(post('/sessions', { levelId }), d, 'r')).body as {
    sessionId: string;
    seed: number;
    token: string;
  };

describe('seguridad: score', () => {
  it('jugadas de otro nivel con un token de a05 → 400 y la sesión sigue disponible', async () => {
    const d = makeDeps();
    const s = await session(d, 'a05');
    const r = await handle(
      post('/scores', { token: s.token, alias: 'Luis_01', moves: honestMoves('a01', s.seed) }),
      d,
      'r',
    );
    expect(r.status).toBe(400);
    expect(d.store.scores).toHaveLength(0);
    const ok = await handle(
      post('/scores', { token: s.token, alias: 'Luis_01', moves: honestMoves('a05', s.seed) }),
      d,
      'r',
    );
    expect(ok.status).toBe(200);
  });

  it('la semilla la fija el token, no el cliente: jugadas de otra semilla no puntúan igual', async () => {
    const d = makeDeps();
    const s = await session(d);
    const r = await handle(
      post('/scores', {
        token: s.token,
        alias: 'Luis_01',
        seed: 1,
        levelId: 'a01',
        moves: honestMoves('a05', s.seed),
      }),
      d,
      'r',
    );
    expect(r.status).toBe(200);
    expect(d.store.scores[0]?.levelId).toBe('a05');
  });

  it('cuerpos hostiles → 400 sin 500 y sin contaminar prototipos', async () => {
    const d = makeDeps();
    const s = await session(d);
    const bodies = [
      'null',
      '[]',
      '"texto"',
      '123',
      '{}',
      '{"__proto__":{"polluted":true},"token":"x","alias":"abc","moves":[]}',
      JSON.stringify({ token: s.token, alias: 'Luis_01', moves: [{ kind: 'card' }] }),
      JSON.stringify({ token: s.token, alias: 'Luis_01', moves: [null, 1, 'x'] }),
      JSON.stringify({ token: s.token, alias: 'Luis_01', moves: 'no-es-lista' }),
      JSON.stringify({ token: 12, alias: 'Luis_01', moves: [] }),
    ];
    for (const b of bodies) {
      const r = await handle(post('/scores', b), d, 'r');
      expect(r.status, b).toBeGreaterThanOrEqual(400);
      expect(r.status, b).toBeLessThan(500);
    }
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(d.store.scores).toHaveLength(0);
  });

  it('alias con saltos de línea, ceros de ancho o letras parecidas de otro alfabeto → 400', async () => {
    const d = makeDeps();
    for (const alias of ['abc\n', 'ab\u200bc', 'Luis\u0430x', ' abc', 'abc ', 'a\tb', '😀😀😀']) {
      const s = await session(d);
      const r = await handle(
        post('/scores', { token: s.token, alias, moves: honestMoves('a05', s.seed) }),
        d,
        'r',
      );
      expect(r.status, JSON.stringify(alias)).toBe(400);
    }
  });

  it('los encabezados de la petición no influyen ni llegan al handler', async () => {
    const d = makeDeps();
    const hostile = {
      'x-forwarded-for': "1.1.1.1'; DROP TABLE scores;--",
      'user-agent': '<script>alert(1)</script>',
      host: 'evil.example',
    };
    const s = await session(d);
    const req = {
      ...post('/scores', { token: s.token, alias: 'Luis_01', moves: honestMoves('a05', s.seed) }),
      headers: hostile,
    };
    const r = await handle(req, d, 'r');
    expect(r.status).toBe(200);
    expect(JSON.stringify(d.store.scores)).not.toMatch(/DROP|script|evil/);
  });
});

describe('seguridad: no se filtra información', () => {
  it('ninguna respuesta de error repite el token, el alias ni las jugadas enviados', async () => {
    const d = makeDeps();
    const s = await session(d);
    const secretAlias = 'ZZ<b>Q';
    const r = await handle(
      post('/scores', { token: s.token, alias: secretAlias, moves: honestMoves('a05', s.seed) }),
      d,
      'r',
    );
    const text = JSON.stringify(r.body);
    expect(r.status).toBe(400);
    expect(text).not.toContain(s.token);
    expect(text).not.toContain(secretAlias);
    expect(JSON.stringify(r)).not.toContain(s.token);
  });

  it('el ranking nunca expone sesión, token ni fecha', async () => {
    const d = makeDeps();
    const s = await session(d);
    await handle(
      post('/scores', { token: s.token, alias: 'Luis_01', moves: honestMoves('a05', s.seed) }),
      d,
      'r',
    );
    const r = await handle({ method: 'GET', path: '/leaderboard/a05', body: undefined }, d, 'r');
    const text = JSON.stringify(r.body);
    expect(text).not.toContain(s.sessionId);
    expect(text).not.toContain(s.token);
    expect(text).not.toMatch(/createdAt|sessionId|token|seed/);
  });

  it('el token de sesión no contiene la clave ni la solución', async () => {
    const d = makeDeps();
    const s = await session(d);
    const payload = Buffer.from(s.token.split('.')[0]!, 'base64url').toString();
    expect(Object.keys(JSON.parse(payload)).sort()).toEqual(['exp', 'lvl', 'seed', 'sid']);
  });
});
