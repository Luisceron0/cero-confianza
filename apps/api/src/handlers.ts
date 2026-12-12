import { randomBytes, randomUUID } from 'node:crypto';
import { LEVELS, score, InvalidMoveError } from '@cero-confianza/core';
import { z } from 'zod';
import { Alias } from './alias.js';
import { errors } from './errors.js';
import { reject, run, type Request, type Response } from './http.js';
import type { Store } from './store.js';

export type { Request, Response } from './http.js';
import { signToken, verifyToken } from './token.js';

export const SESSION_TTL_MS = 30 * 60 * 1000;
export const MAX_MOVES = 500;
export const MAX_BODY_BYTES = 64 * 1024;
export const LEADERBOARD_SIZE = 20;

export interface Deps {
  store: Store;
  secret: Buffer;
  now: () => number;
  newId: () => string;
  newSeed: () => number;
  /** Registra la causa real de un 500 (solo en servidor; nunca va al cliente). */
  logError?: (e: unknown) => void;
}

export const realDeps = (store: Store, secret: Buffer): Deps => ({
  store,
  secret,
  now: () => Date.now(),
  newId: () => randomUUID(),
  newSeed: () => randomBytes(4).readUInt32BE(0),
});

const LevelId = z.string().regex(/^[a-z0-9-]{1,40}$/);
const MoveSchema = z.object({
  kind: z.enum(['card', 'fix']),
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
});
const SessionBody = z.object({ levelId: LevelId });
// Sin .strict(): un campo `score` del cliente se descarta y nunca se lee (RF-006).
const ScoreBody = z.object({
  token: z.string().min(10).max(600),
  alias: Alias,
  moves: z.array(MoveSchema).max(MAX_MOVES),
});

function parseJson(raw: string | undefined): unknown {
  if (raw === undefined) throw errors.badRequest('Falta el cuerpo');
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) throw errors.tooLarge();
  try {
    return JSON.parse(raw);
  } catch {
    throw errors.badRequest('JSON inválido');
  }
}

export function parseBody<T>(schema: z.ZodType<T>, raw: string | undefined): T {
  const r = schema.safeParse(parseJson(raw));
  if (!r.success) {
    // Los 413 por jugadas de más se distinguen del resto de errores de forma.
    if (r.error.issues.some((i) => i.code === 'too_big' && i.path[0] === 'moves'))
      throw errors.tooLarge();
    throw errors.badRequest();
  }
  return r.data;
}

export const levelOrNull = (id: string) => (Object.hasOwn(LEVELS, id) ? LEVELS[id] : undefined);

async function createSession(req: Request, d: Deps): Promise<Response> {
  const { levelId } = parseBody(SessionBody, req.body);
  if (!levelOrNull(levelId)) throw errors.badRequest('Nivel desconocido');
  const now = d.now();
  const rec = {
    id: d.newId(),
    levelId,
    seed: d.newSeed(),
    issuedAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  await d.store.putSession(rec);
  const token = signToken(
    { sid: rec.id, lvl: levelId, seed: rec.seed, exp: rec.expiresAt },
    d.secret,
  );
  return {
    status: 200,
    body: { sessionId: rec.id, seed: rec.seed, token, expiresAt: rec.expiresAt },
  };
}

async function submitScore(req: Request, d: Deps): Promise<Response> {
  const body = parseBody(ScoreBody, req.body);
  const t = verifyToken(body.token, d.secret);
  const now = d.now();
  if (t.exp <= now) throw errors.sessionUsed();

  // Se ignora cualquier puntaje del cliente: ScoreBody descarta campos extra y el servidor rejuega.
  let result;
  try {
    result = score(t.seed, body.moves, t.lvl);
  } catch (e) {
    if (e instanceof InvalidMoveError)
      return reject(errors.badRequest('Jugadas inválidas'), 'replay_invalid');
    throw e;
  }

  // `points` sale solo del rejuego en el servidor; el cuerpo del cliente no aporta ningún puntaje.
  const { score: points, turns } = result;

  // Uso único: la escritura condicional decide; reenvío o carrera → 409.
  if (!(await d.store.consumeSession(t.sid, now))) {
    return reject(errors.sessionUsed(), 'session_reused');
  }
  await d.store.putScore({
    levelId: t.lvl,
    sessionId: t.sid,
    alias: body.alias,
    score: points,
    turns,
    createdAt: now,
  });
  const rank = await d.store.rankOf(t.lvl, points);
  return { status: 200, body: { score: points, rank } };
}

async function leaderboard(levelId: string, d: Deps): Promise<Response> {
  if (!LevelId.safeParse(levelId).success || !levelOrNull(levelId)) throw errors.notFound();
  return { status: 200, body: await d.store.top(levelId, LEADERBOARD_SIZE) };
}

/** Enrutador puro: sin I/O propio, sin leer headers. */
export function handle(req: Request, d: Deps, requestId: string): Promise<Response> {
  return run(
    async () => {
      const m = /^\/leaderboard\/([^/]+)$/.exec(req.path);
      if (req.method === 'POST' && req.path === '/sessions') return createSession(req, d);
      if (req.method === 'POST' && req.path === '/scores') return submitScore(req, d);
      if (req.method === 'GET' && m?.[1] !== undefined) return leaderboard(m[1], d);
      throw errors.notFound();
    },
    requestId,
    d.logError,
  );
}
