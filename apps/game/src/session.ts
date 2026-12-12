// Estado de la partida en un módulo puro: las escenas lo leen y dibujan, nunca lo guardan.
import { createSession } from './api.js';
import {
  LEVELS,
  newGame,
  step,
  scoreOf,
  type GameState,
  type Level,
  type Move,
  type Outcome,
} from '@cero-confianza/core';

export interface Session {
  level: Level;
  state: GameState;
  moves: Move[];
  /** Token HMAC de la sesión del servidor; ausente en modo local (sin ranking ni tutor). */
  token?: string;
}

let current: Session | null = null;

/** Semilla de la partida. Local mientras no haya API; luego la emite el servidor (token HMAC). */
export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
}

export function startSession(levelId: string, seed: number = randomSeed()): Session {
  const level = Object.hasOwn(LEVELS, levelId) ? LEVELS[levelId] : undefined;
  if (!level) throw new Error(`nivel desconocido: ${levelId}`);
  current = { level, state: newGame(level, seed), moves: [] };
  return current;
}

/** Inicia la partida con semilla y token del servidor si hay API; si no, en modo local. */
export async function startSessionOnline(levelId: string): Promise<Session> {
  const server = await createSession(levelId);
  const s = startSession(levelId, server?.seed);
  if (server) s.token = server.token;
  return s;
}

export function getSession(): Session {
  if (!current) throw new Error('no hay partida en curso');
  return current;
}

export function hasSession(): boolean {
  return current !== null;
}

export function choose(move: Move): Outcome {
  const s = getSession();
  const { state, outcome } = step(s.level, s.state, move);
  s.state = state;
  s.moves.push(move);
  return outcome;
}

export function currentScore(): number {
  return scoreOf(getSession().state);
}

/** Recorrido de nodos desde el inicial (el esquema garantiza una sola salida por nodo). */
export function pathOf(level: Level): string[] {
  const out: string[] = [];
  let id: string | undefined = level.startNodeId;
  while (id && !out.includes(id)) {
    out.push(id);
    id = level.edges.find((e) => e.from === id)?.to;
  }
  return out;
}

export type NodeStatus = 'active' | 'current' | 'broken' | 'fixed';

export function nodeStatuses(s: Session): Map<string, NodeStatus> {
  const path = pathOf(s.level);
  const cur = path.indexOf(s.state.nodeId);
  const out = new Map<string, NodeStatus>();
  path.forEach((id, i) => {
    const node = s.level.nodes.find((n) => n.id === id);
    if (s.state.phase === 'attack') {
      out.set(id, i < cur ? 'broken' : i === cur ? 'current' : 'active');
    } else if (s.state.phase === 'defense') {
      if (i === cur) out.set(id, 'current');
      else out.set(id, i < cur && node?.fixId ? 'fixed' : 'broken');
    } else {
      out.set(id, node?.fixId ? 'fixed' : 'broken');
    }
  });
  return out;
}
