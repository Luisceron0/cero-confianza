// Cliente del API (SRS §6.5). Todo lo que devuelve el servidor se trata como texto no confiable.
import type { Move } from '@cero-confianza/core';

const BASE: string | undefined = import.meta.env['VITE_API_URL'] || undefined;
const TIMEOUT_MS = 6000;
/** Crear la sesión bloquea el menú: con la API lenta, mejor jugar en modo local pronto (p95 real ≈ 0,2 s). */
const SESSION_TIMEOUT_MS = 3500;
/** Defensa en profundidad: el servidor ya limita estos textos; el cliente no confía en que lo haga. */
const MAX_ALIAS = 16;
const MAX_ANSWER = 2000;

/** Sin VITE_API_URL el juego corre en modo local: sin ranking ni tutor. */
export const apiEnabled = BASE !== undefined;

export interface ServerSession {
  seed: number;
  token: string;
}
export type SubmitResult =
  { ok: true; score: number; rank: number } | { ok: false; message: string };
export interface AskReply {
  answer: string;
  blocked: boolean;
  source: { label: string; url: string };
}

async function call(
  path: string,
  init?: RequestInit,
  timeoutMs = TIMEOUT_MS,
): Promise<{ status: number; json: unknown } | null> {
  if (!BASE) return null;
  try {
    const res = await fetch(`${BASE}${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    return { status: res.status, json: await res.json().catch(() => null) };
  } catch {
    return null;
  }
}

const post = (path: string, body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/**
 * Despierta la Lambda al abrir la página: su arranque en frío puede pasar de SESSION_TIMEOUT_MS y
 * dejar la primera partida en modo local, sin ranking ni tutor. El resultado no importa.
 */
export const warmUp = (): void => void call('/leaderboard/a05');

export async function createSession(levelId: string): Promise<ServerSession | null> {
  const r = await call('/sessions', post('/sessions', { levelId }), SESSION_TIMEOUT_MS);
  if (r?.status !== 200 || !isObj(r.json)) return null;
  const { seed, token } = r.json;
  return typeof seed === 'number' && typeof token === 'string' ? { seed, token } : null;
}

export async function submitScore(
  token: string,
  alias: string,
  moves: readonly Move[],
): Promise<SubmitResult> {
  const r = await call('/scores', post('/scores', { token, alias, moves }));
  if (!r) return { ok: false, message: 'No se pudo contactar al servidor.' };
  if (
    r.status === 200 &&
    isObj(r.json) &&
    typeof r.json['score'] === 'number' &&
    typeof r.json['rank'] === 'number'
  ) {
    return { ok: true, score: r.json['score'], rank: r.json['rank'] };
  }
  if (r.status === 429) {
    return {
      ok: false,
      message: 'Hay muchos envíos ahora mismo. Espera unos segundos e inténtalo de nuevo.',
    };
  }
  if (r.status >= 500) {
    return {
      ok: false,
      message: 'No se pudo guardar tu puntaje ahora. Inténtalo de nuevo en unos segundos.',
    };
  }
  const code = isObj(r.json) && isObj(r.json['error']) ? r.json['error']['code'] : undefined;
  const messages: Record<string, string> = {
    bad_request:
      'Alias o jugadas no válidos (el alias debe tener de 3 a 16 caracteres: letras, números, _ y -).',
    session_unavailable: 'Esta partida ya se envió o expiró.',
    bad_signature: 'La sesión no es válida.',
    payload_too_large: 'El registro de jugadas es demasiado grande.',
  };
  return { ok: false, message: messages[String(code)] ?? 'El servidor rechazó el envío.' };
}

export async function leaderboard(
  levelId: string,
): Promise<{ alias: string; score: number }[] | null> {
  const r = await call(`/leaderboard/${encodeURIComponent(levelId)}`);
  if (r?.status !== 200 || !Array.isArray(r.json)) return null;
  return r.json
    .filter(
      (x): x is { alias: string; score: number } =>
        isObj(x) && typeof x['alias'] === 'string' && typeof x['score'] === 'number',
    )
    .slice(0, 20)
    .map((x) => ({ alias: x.alias.slice(0, MAX_ALIAS), score: x.score }));
}

/** null = tutor no disponible (503, sin red, sin API): la interfaz oculta el botón. */
export async function ask(
  token: string,
  nodeId: string,
  question: string,
): Promise<AskReply | null> {
  const r = await call('/ask', post('/ask', { token, nodeId, question }));
  if (r?.status !== 200 || !isObj(r.json)) return null;
  const { answer, blocked, source } = r.json;
  if (typeof answer !== 'string' || typeof blocked !== 'boolean' || !isObj(source)) return null;
  if (typeof source['label'] !== 'string' || typeof source['url'] !== 'string') return null;
  return {
    answer: answer.slice(0, MAX_ANSWER),
    blocked,
    source: { label: source['label'], url: source['url'] },
  };
}
