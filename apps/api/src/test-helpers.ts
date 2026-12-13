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

/** Jugador honesto: elige la correcta; con `mistakes` falla una vez por decisión, hasta ese tope por pasada. */
export function honestMoves(levelId: string, seed: number, mistakes = 0): Move[] {
  const level = LEVELS[levelId]!;
  const moves: Move[] = [];
  let state = newGame(level, seed);
  let usedInPass = 0;
  let lastKind = '';
  while (state.pending) {
    const p = state.pending;
    if (p.kind !== lastKind) usedInPass = 0;
    lastKind = p.kind;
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
    const slip = usedInPass < mistakes && wrong.length > 0;
    if (slip) usedInPass++;
    for (const id of [...(slip ? wrong.slice(0, 1) : []), right]) {
      const m: Move = { kind: p.kind, id };
      moves.push(m);
      state = step(level, state, m).state;
    }
  }
  return moves;
}

/** Jugador que siempre se equivoca: pierde por la alarma y nunca termina la partida. */
export function losingMoves(levelId: string, seed: number): Move[] {
  const level = LEVELS[levelId]!;
  const moves: Move[] = [];
  let state = newGame(level, seed);
  while (state.pending) {
    const p = state.pending;
    const all =
      p.kind === 'card'
        ? level.encounters
            .find((e) => e.id === p.refId)!
            .cards.map((c) => ({ id: c.id, wrong: c.effect.kind === 'bounce' }))
        : level.fixes
            .find((f) => f.id === p.refId)!
            .options.map((o) => ({ id: o.id, wrong: !o.correct }));
    const open = all.filter((o) => !p.disabled.includes(o.id));
    // Primero las falsas; si el encuentro de enseñanza ya las agotó, la única que queda.
    const m: Move = { kind: p.kind, id: (open.find((o) => o.wrong) ?? open[0])!.id };
    moves.push(m);
    state = step(level, state, m).state;
  }
  return moves;
}
