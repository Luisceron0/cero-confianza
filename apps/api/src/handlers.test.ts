import { LEVELS } from '@cero-confianza/core';
import { describe, expect, it } from 'vitest';
import { handle, MAX_MOVES, SESSION_TTL_MS, type Deps } from './handlers.js';
import { honestMoves, losingMoves, makeDeps, SECRET } from './test-helpers.js';
import { signToken, verifyToken } from './token.js';
import { MemoryStore } from './memory-store.js';

const post = (path: string, body: unknown) => ({
  method: 'POST',
  path,
  body: typeof body === 'string' ? body : JSON.stringify(body),
});
const err = (r: { body: unknown }) =>
  (r.body as { error: { code: string; message: string; requestId: string } }).error;

async function newSession(d: Deps, levelId = 'a05') {
  const r = await handle(post('/sessions', { levelId }), d, 'req-1');
  expect(r.status).toBe(200);
  return r.body as { sessionId: string; seed: number; token: string; expiresAt: number };
}

async function play(d: Deps, over: Record<string, unknown> = {}, mistakes = 0) {
  const s = await newSession(d);
  const res = await handle(
    post('/scores', {
      token: s.token,
      alias: 'Luis_01',
      moves: honestMoves('a05', s.seed, mistakes),
      ...over,
    }),
    d,
    'req-2',
  );
  return { s, res };
}

describe('POST /sessions', () => {
  it('emite sesión firmada con semilla y expiración', async () => {
    const d = makeDeps();
    const s = await newSession(d);
    expect(s.seed).toBe(4242);
    expect(s.expiresAt).toBe(d.clock.t + SESSION_TTL_MS);
    expect(verifyToken(s.token, SECRET)).toMatchObject({
      sid: s.sessionId,
      lvl: 'a05',
      seed: 4242,
    });
    expect(d.store.sessions.size).toBe(1);
  });
  it('rechaza nivel desconocido, cuerpo inválido y JSON roto', async () => {
    const d = makeDeps();
    expect((await handle(post('/sessions', { levelId: 'zzz' }), d, 'r')).status).toBe(400);
    expect((await handle(post('/sessions', { levelId: '__proto__' }), d, 'r')).status).toBe(400);
    expect((await handle(post('/sessions', { levelId: 5 }), d, 'r')).status).toBe(400);
    expect((await handle(post('/sessions', '{no es json'), d, 'r')).status).toBe(400);
    expect(
      (await handle({ method: 'POST', path: '/sessions', body: undefined }, d, 'r')).status,
    ).toBe(400);
    expect(d.store.sessions.size).toBe(0);
  });
});

describe('todos los niveles en el servidor', () => {
  it.each(Object.keys(LEVELS))(
    '%s: sesión, partida honesta y partida perdida (el servidor rejuega con el mismo motor)',
    async (levelId) => {
      const d = makeDeps();
      const s = await newSession(d, levelId);
      const honest = await handle(
        post('/scores', {
          token: s.token,
          alias: 'Luis_01',
          moves: honestMoves(levelId, s.seed, 1),
        }),
        d,
        'r1',
      );
      expect(honest.status).toBe(200);
      expect((honest.body as { score: number }).score).toBeGreaterThan(0);
      const s2 = await newSession(d, levelId);
      const lost = await handle(
        post('/scores', {
          token: s2.token,
          alias: 'Luis_01',
          moves: losingMoves(levelId, s2.seed),
        }),
        d,
        'r2',
      );
      expect(lost.status).toBe(400);
    },
  );
});

describe('POST /scores', () => {
  it('partida honesta: guarda el puntaje del servidor y devuelve posición', async () => {
    const d = makeDeps();
    const { res } = await play(d);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ score: 600, rank: 1 });
    expect(d.store.scores).toHaveLength(1);
    expect(d.store.scores[0]).toMatchObject({ alias: 'Luis_01', score: 600, levelId: 'a05' });
  });

  it('puntaje falsificado: se ignora y se guarda el recalculado', async () => {
    const d = makeDeps();
    const { res } = await play(d, { score: 999999 }, 1);
    expect(res.status).toBe(200);
    const stored = d.store.scores[0]!;
    expect(stored.score).not.toBe(999999);
    expect((res.body as { score: number }).score).toBe(stored.score);
    expect(stored.score).toBeLessThan(600);
  });

  it('reenvío de la misma sesión → 409 y no se guarda un segundo puntaje', async () => {
    const d = makeDeps();
    const s = await newSession(d);
    const body = { token: s.token, alias: 'Luis_01', moves: honestMoves('a05', s.seed) };
    expect((await handle(post('/scores', body), d, 'r')).status).toBe(200);
    const again = await handle(post('/scores', body), d, 'r2');
    expect(again.status).toBe(409);
    expect(again.reason).toBe('session_reused');
    expect(d.store.scores).toHaveLength(1);
  });

  it('dos envíos en paralelo: solo uno gana', async () => {
    const d = makeDeps();
    const s = await newSession(d);
    const body = { token: s.token, alias: 'Luis_01', moves: honestMoves('a05', s.seed) };
    const [a, b] = await Promise.all([
      handle(post('/scores', body), d, 'a'),
      handle(post('/scores', body), d, 'b'),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(d.store.scores).toHaveLength(1);
  });

  it('token alterado o firmado con otra clave → 401', async () => {
    const d = makeDeps();
    const s = await newSession(d);
    const moves = honestMoves('a05', s.seed);
    const [body, sig] = s.token.split('.') as [string, string];
    const forgedPayload = Buffer.from(
      JSON.stringify({ ...verifyToken(s.token, SECRET), seed: 1 }),
    ).toString('base64url');
    for (const token of [
      `${body}.${sig.slice(0, -2)}AA`,
      `${forgedPayload}.${sig}`,
      signToken(verifyToken(s.token, SECRET), Buffer.from('otra-clave-distinta-0123456789012345')),
      'sin-punto-pero-largo',
      `${body}.`,
      `${body}.${sig}.extra`,
    ]) {
      const r = await handle(post('/scores', { token, alias: 'Luis_01', moves }), d, 'r');
      expect(r.status, token).toBe(401);
    }
    expect(d.store.scores).toHaveLength(0);
  });

  it('sesión expirada → 409', async () => {
    const d = makeDeps();
    const s = await newSession(d);
    d.clock.t += SESSION_TTL_MS + 1;
    const r = await handle(
      post('/scores', { token: s.token, alias: 'Luis_01', moves: honestMoves('a05', s.seed) }),
      d,
      'r',
    );
    expect(r.status).toBe(409);
  });

  it('más de 500 jugadas → 413 y sin consumir la sesión', async () => {
    const d = makeDeps();
    const s = await newSession(d);
    const moves = Array.from({ length: MAX_MOVES + 1 }, () => ({ kind: 'card', id: 'x' }));
    const r = await handle(post('/scores', { token: s.token, alias: 'Luis_01', moves }), d, 'r');
    expect(r.status).toBe(413);
    expect(d.store.sessions.get(s.sessionId)!.used).toBe(false);
  });

  it('cuerpo mayor al límite → 413', async () => {
    const d = makeDeps();
    expect((await handle(post('/scores', 'x'.repeat(70_000)), d, 'r')).status).toBe(413);
  });

  it('alias inválidos → 400 (incluido HTML y palabras prohibidas)', async () => {
    const d = makeDeps();
    for (const alias of [
      '<b>x</b>',
      'ab',
      'a'.repeat(17),
      'con espacio',
      'ñandú',
      'mi@mail',
      'Pu7a_01',
      'FUCK-you',
      '',
    ]) {
      const { res } = await play(d, { alias });
      expect(res.status, alias).toBe(400);
    }
    expect(d.store.scores).toHaveLength(0);
  });

  it('jugadas inválidas o partida incompleta → 400 sin consumir la sesión (se puede reintentar)', async () => {
    const d = makeDeps();
    const s = await newSession(d);
    const good = honestMoves('a05', s.seed);
    for (const moves of [[], good.slice(0, 3), [{ kind: 'card', id: 'no-existe' }]]) {
      const r = await handle(post('/scores', { token: s.token, alias: 'Luis_01', moves }), d, 'r');
      expect(r.status).toBe(400);
      expect(r.reason).toBe('replay_invalid');
    }
    expect(d.store.sessions.get(s.sessionId)!.used).toBe(false);
    expect(
      (await handle(post('/scores', { token: s.token, alias: 'Luis_01', moves: good }), d, 'r'))
        .status,
    ).toBe(200);
  });

  it('partida perdida por la alarma → 400 y no se guarda nada, ni con jugadas extra', async () => {
    const d = makeDeps();
    const s = await newSession(d);
    const lost = losingMoves('a05', s.seed);
    const extra = [...lost, ...honestMoves('a05', s.seed).slice(0, 2)];
    for (const moves of [lost, extra]) {
      const r = await handle(post('/scores', { token: s.token, alias: 'Luis_01', moves }), d, 'r');
      expect(r.status).toBe(400);
      expect(r.reason).toBe('replay_invalid');
    }
    expect(d.store.sessions.get(s.sessionId)!.used).toBe(false);
    expect(d.store.scores?.length ?? 0).toBe(0);
  });

  it('un campo inesperado en las jugadas no se acepta', async () => {
    const d = makeDeps();
    const s = await newSession(d);
    const r = await handle(
      post('/scores', {
        token: s.token,
        alias: 'Luis_01',
        moves: [
          { kind: 'card', id: 'x', score: 9 },
          { kind: 'raro', id: 'x' },
        ],
      }),
      d,
      'r',
    );
    expect(r.status).toBe(400);
  });
});

describe('GET /leaderboard/{level}', () => {
  it('top ordenado de mayor a menor y limitado a 20', async () => {
    const d = makeDeps();
    for (let i = 0; i < 25; i++) {
      const s = await newSession(d);
      await handle(
        post('/scores', {
          token: s.token,
          alias: `J${String(i).padStart(2, '0')}x`,
          moves: honestMoves('a05', s.seed, i % 3),
        }),
        d,
        'r',
      );
    }
    const r = await handle({ method: 'GET', path: '/leaderboard/a05', body: undefined }, d, 'r');
    const rows = r.body as { alias: string; score: number }[];
    expect(rows).toHaveLength(20);
    expect(rows.map((x) => x.score)).toEqual([...rows.map((x) => x.score)].sort((a, b) => b - a));
    expect(Object.keys(rows[0]!).sort()).toEqual(['alias', 'score']);
  });
  it('nivel desconocido → 404', async () => {
    const d = makeDeps();
    for (const lvl of ['zzz', '__proto__', 'constructor', 'A05', '..%2f']) {
      expect(
        (await handle({ method: 'GET', path: `/leaderboard/${lvl}`, body: undefined }, d, 'r'))
          .status,
        lvl,
      ).toBe(404);
    }
  });
});

describe('errores', () => {
  it('ruta desconocida → 404 con la forma única de error y el requestId', async () => {
    const r = await handle(
      { method: 'GET', path: '/nada', body: undefined },
      makeDeps(),
      'abc-123',
    );
    expect(r.status).toBe(404);
    expect(err(r)).toEqual({ code: 'not_found', message: 'No encontrado', requestId: 'abc-123' });
  });
  it('un fallo interno no filtra detalles y queda registrado en servidor', async () => {
    const seen: unknown[] = [];
    const store = new MemoryStore();
    store.putSession = async () => {
      throw new Error('secreto-interno: tabla xyz');
    };
    const d = makeDeps({ store, logError: (e) => seen.push(e) });
    const r = await handle(post('/sessions', { levelId: 'a05' }), d, 'req-9');
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain('secreto-interno');
    expect(err(r).requestId).toBe('req-9');
    expect(seen).toHaveLength(1);
  });
});
