import { InvalidMoveError, replay, stateHash, type GameState, type Move } from './engine.js';
import type { Level } from './level.js';
import { LEVELS } from './levels.js';

export const POINTS_PER_CORRECT = 100;
export const PENALTY_PER_ERROR = 40;

export interface ScoreResult {
  score: number;
  turns: number;
  errors: number;
  correct: number;
  stateHash: string;
}

export function scoreOf(state: GameState): number {
  return Math.max(0, state.scored * POINTS_PER_CORRECT - state.errors * PENALTY_PER_ERROR);
}

/**
 * Puntaje puro: misma entrada, mismo resultado en el cliente y en la Lambda.
 * Lanza InvalidMoveError si el registro es inválido o la partida no terminó.
 */
export function score(
  seed: number,
  moves: readonly Move[],
  levelId: string,
  levels: Readonly<Record<string, Level>> = LEVELS,
): ScoreResult {
  const level = Object.hasOwn(levels, levelId) ? levels[levelId] : undefined;
  if (!level) throw new InvalidMoveError('nivel desconocido');
  const state = replay(level, seed, moves);
  // Una partida perdida (alarma) tampoco puntúa ni entra al ranking.
  if (state.phase === 'lost') throw new InvalidMoveError('la partida se perdió');
  if (state.phase !== 'done') throw new InvalidMoveError('la partida no terminó');
  return {
    score: scoreOf(state),
    turns: state.turns,
    errors: state.errors,
    correct: state.scored,
    stateHash: stateHash(state),
  };
}
