import { LEVELS, newGame, step, type Move } from '@cero-confianza/core';
import { MemoryStore } from './memory-store.js';
import type { Deps } from './handlers.js';

export const SECRET = Buffer.from('clave-de-prueba-solo-para-tests-0123456789');

export function makeDeps(
  over: Partial<Deps> = {},
): Deps & { store: MemoryStore; clock: { t: number } } {
  const clock = { t: 1_700_000_000_000 };
  let n = 0;
  const store = new MemoryStore();
  return {
    store,
    secret: SECRET,
    now: () => clock.t,
    newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    newSeed: () => 4242,
    clock,
    ...over,
  } as Deps & { store: MemoryStore; clock: { t: number } };
}

/** Jugador honesto: elige siempre la respuesta correcta (con `mistakes` errores previos por decisión). */
export function honestMoves(levelId: string, seed: number, mistakes = 0): Move[] {
  const level = LEVELS[levelId]!;
  const moves: Move[] = [];
  let state = newGame(level, seed);
  while (state.pending) {
    const p = state.pending;
    const wrong: string[] = [];
    let right = '';
    if (p.kind === 'card') {
      for (const c of level.encounters.find((e) => e.id === p.refId)!.cards) {
        if (c.effect.kind === 'breach') right = c.id;
        else wrong.push(c.id);
      }
    } else {
      for (const o of level.fixes.find((f) => f.id === p.refId)!.options) {
        if (o.correct) right = o.id;
        else wrong.push(o.id);
      }
    }
    for (const id of [...wrong.slice(0, mistakes), right]) {
      const m: Move = { kind: p.kind, id };
      moves.push(m);
      state = step(level, state, m).state;
    }
  }
  return moves;
}
