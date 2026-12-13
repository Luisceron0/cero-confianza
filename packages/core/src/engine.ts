import { hashString } from './hash.js';
import { nextNodeId } from './graph.js';
import type { CardEffect, Level } from './level.js';
import { createRng, shuffle } from './prng.js';

/** `lost`: la alarma llegó al máximo de fallos de la pasada. No puntúa ni entra al ranking. */
export type Phase = 'attack' | 'defense' | 'done' | 'lost';
export type Pass = 'attack' | 'defense';

/** Decisión abierta: el jugador elige una carta (ataque) o una opción de arreglo (defensa). */
export interface Pending {
  kind: 'card' | 'fix';
  refId: string;
  /** Orden barajado de ids con la semilla de la partida. */
  order: string[];
  /** Ids ya descartados por error en esta decisión. */
  disabled: string[];
}

/** Estado 100 % serializable: sin funciones, sin reloj, sin referencias a Phaser. */
export interface GameState {
  levelId: string;
  seed: number;
  rng: number;
  phase: Phase;
  /** Pasada en la que se perdió; null mientras la partida sigue o si se completó. */
  lostIn: Pass | null;
  nodeId: string;
  pending: Pending | null;
  scored: number;
  errors: number;
  /** Fallos de la pasada en curso (se reinicia al cambiar de pasada). El de enseñanza no cuenta. */
  strikes: number;
  turns: number;
}

export interface Move {
  kind: 'card' | 'fix';
  id: string;
}

export interface Outcome {
  correct: boolean;
  /** Pista (carta) o explicación (arreglo). */
  text: string;
  teaching: boolean;
}

export const MAX_MOVES = 500;

export class InvalidMoveError extends Error {}

/** Único intérprete de efectos de carta. */
export function applyEffect(effect: CardEffect): { advance: boolean; text: string } {
  switch (effect.kind) {
    case 'breach':
      return { advance: true, text: '' };
    case 'bounce':
      return { advance: false, text: effect.hint };
  }
}

function nodeOf(level: Level, nodeId: string) {
  const node = level.nodes.find((n) => n.id === nodeId);
  if (!node) throw new Error(`nodo inexistente: ${nodeId}`);
  return node;
}

/** Avanza por nodos sin decisión hasta la siguiente decisión, el cambio de fase o el fin. */
function settle(level: Level, state: GameState): GameState {
  const rng = createRng(state.rng);
  let { phase, nodeId } = state;
  let pending: Pending | null = null;
  // Cota: dos pasadas completas por el grafo.
  for (let guard = 0; guard <= level.nodes.length * 2 + 2; guard++) {
    const node = nodeOf(level, nodeId);
    if (phase === 'attack' && node.encounterId) {
      const enc = level.encounters.find((e) => e.id === node.encounterId);
      if (!enc) throw new Error(`encuentro inexistente: ${node.encounterId}`);
      pending = {
        kind: 'card',
        refId: enc.id,
        order: shuffle(
          enc.cards.map((c) => c.id),
          rng,
        ),
        disabled: [],
      };
      break;
    }
    if (phase === 'defense' && node.fixId) {
      const fix = level.fixes.find((f) => f.id === node.fixId);
      if (!fix) throw new Error(`arreglo inexistente: ${node.fixId}`);
      pending = {
        kind: 'fix',
        refId: fix.id,
        order: shuffle(
          fix.options.map((o) => o.id),
          rng,
        ),
        disabled: [],
      };
      break;
    }
    if (nodeId === level.finalNodeId) {
      if (phase === 'attack' && level.fixes.length > 0) {
        phase = 'defense';
        nodeId = level.startNodeId;
        continue;
      }
      phase = 'done';
      break;
    }
    const next = nextNodeId(level, nodeId);
    if (!next) throw new Error(`callejón sin salida: ${nodeId}`);
    nodeId = next;
  }
  // Al pasar de ataque a defensa la alarma vuelve a cero: cada pasada tiene su propio margen.
  const strikes = phase === state.phase ? state.strikes : 0;
  return { ...state, rng: rng.state(), phase, nodeId, pending, strikes };
}

export function newGame(level: Level, seed: number): GameState {
  const s = seed >>> 0;
  return settle(level, {
    levelId: level.id,
    seed: s,
    rng: s,
    phase: 'attack',
    lostIn: null,
    nodeId: level.startNodeId,
    pending: null,
    scored: 0,
    errors: 0,
    strikes: 0,
    turns: 0,
  });
}

export function step(
  level: Level,
  state: GameState,
  move: Move,
): { state: GameState; outcome: Outcome } {
  const p = state.pending;
  if (!p) throw new InvalidMoveError('la partida no espera jugadas');
  if (p.kind !== move.kind) throw new InvalidMoveError('tipo de jugada incorrecto');
  if (!p.order.includes(move.id) || p.disabled.includes(move.id))
    throw new InvalidMoveError('jugada no disponible');

  let advance: boolean;
  let text: string;
  let teaching = false;
  if (p.kind === 'card') {
    const enc = level.encounters.find((e) => e.id === p.refId);
    const card = enc?.cards.find((c) => c.id === move.id);
    if (!enc || !card) throw new InvalidMoveError('carta inexistente');
    teaching = enc.teaching;
    ({ advance, text } = applyEffect(card.effect));
  } else {
    const opt = level.fixes.find((f) => f.id === p.refId)?.options.find((o) => o.id === move.id);
    if (!opt) throw new InvalidMoveError('opción inexistente');
    advance = opt.correct;
    text = opt.explanation;
  }

  const turns = state.turns + 1;
  if (!advance) {
    const strikes = state.strikes + (teaching ? 0 : 1);
    const base = { ...state, turns, strikes, errors: state.errors + (teaching ? 0 : 1) };
    // Un fallo de verdad cuenta: al llegar al máximo de la pasada la partida se pierde.
    if (strikes >= level.maxStrikes && (state.phase === 'attack' || state.phase === 'defense')) {
      const lost: GameState = { ...base, phase: 'lost', lostIn: state.phase, pending: null };
      return { state: lost, outcome: { correct: false, text, teaching } };
    }
    const next: GameState = { ...base, pending: { ...p, disabled: [...p.disabled, move.id] } };
    return { state: next, outcome: { correct: false, text, teaching } };
  }
  const nodeId = nextNodeId(level, state.nodeId) ?? state.nodeId;
  const advanced: GameState = {
    ...state,
    turns,
    scored: state.scored + (teaching ? 0 : 1),
    nodeId,
    pending: null,
  };
  return { state: settle(level, advanced), outcome: { correct: true, text, teaching } };
}

/** Rejuega un registro completo; lanza InvalidMoveError ante cualquier jugada inválida. */
export function replay(level: Level, seed: number, moves: readonly Move[]): GameState {
  if (moves.length > MAX_MOVES) throw new InvalidMoveError('demasiadas jugadas');
  let state = newGame(level, seed);
  for (const m of moves) state = step(level, state, m).state;
  return state;
}

export function stateHash(state: GameState): string {
  return hashString(JSON.stringify(state));
}
