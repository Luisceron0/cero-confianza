// Invariantes de las reglas, probadas en todos los niveles registrados con muchas partidas al azar.
// Nacen de un fallo real: se podía llegar a "Sistema asegurado" equivocándose en todo, porque un
// error solo descartaba una carta. Aquí se fija que equivocarse cuesta y que no hay partidas atascadas.
import { describe, expect, it } from 'vitest';
import {
  InvalidMoveError,
  MAX_MOVES,
  newGame,
  replay,
  stateHash,
  step,
  type GameState,
  type Move,
} from './engine.js';
import type { Level } from './level.js';
import { LEVELS } from './levels.js';
import { createRng } from './prng.js';
import { score, scoreOf } from './score.js';

const levels = Object.values(LEVELS);

type Policy = (lvl: Level, s: GameState, rnd: () => number) => Move;

const options = (lvl: Level, s: GameState) => {
  const p = s.pending!;
  const ok: { id: string; right: boolean }[] =
    p.kind === 'card'
      ? lvl.encounters
          .find((e) => e.id === p.refId)!
          .cards.map((c) => ({ id: c.id, right: c.effect.kind === 'breach' }))
      : lvl.fixes
          .find((f) => f.id === p.refId)!
          .options.map((o) => ({ id: o.id, right: o.correct }));
  return { kind: p.kind, list: ok.filter((o) => !p.disabled.includes(o.id)) };
};

const pick = (kind: Move['kind'], list: { id: string; right: boolean }[], i: number): Move => ({
  kind,
  id: list[i]!.id,
});

const random: Policy = (lvl, s, rnd) => {
  const { kind, list } = options(lvl, s);
  return pick(kind, list, Math.floor(rnd() * list.length));
};
const worst: Policy = (lvl, s) => {
  const { kind, list } = options(lvl, s);
  const i = list.findIndex((o) => !o.right);
  return pick(kind, list, i >= 0 ? i : 0);
};
const best: Policy = (lvl, s) => {
  const { kind, list } = options(lvl, s);
  return pick(
    kind,
    list,
    list.findIndex((o) => o.right),
  );
};

function play(lvl: Level, seed: number, policy: Policy, rnd: () => number) {
  let state = newGame(lvl, seed);
  const moves: Move[] = [];
  const history: GameState[] = [state];
  while (state.pending && moves.length < MAX_MOVES) {
    const m = policy(lvl, state, rnd);
    moves.push(m);
    state = step(lvl, state, m).state;
    history.push(state);
  }
  return { state, moves, history };
}

describe.each(levels.map((l) => [l.id, l] as const))('invariantes de %s', (_id, lvl) => {
  it('equivocarse siempre termina en alarma: no se puede ganar fallando', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const r = play(lvl, seed, worst, createRng(seed).next);
      expect(r.state.phase, `semilla ${seed}`).toBe('lost');
      expect(r.state.lostIn).toBe('attack');
      expect(() => score(seed, r.moves, lvl.id)).toThrow(InvalidMoveError);
      // Ya perdida, no admite más jugadas.
      expect(() => step(lvl, r.state, { kind: 'card', id: 'x' })).toThrow(InvalidMoveError);
    }
  });

  it('jugar bien siempre gana sin un solo error, con cualquier semilla', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const r = play(lvl, seed, best, createRng(seed).next);
      expect(r.state.phase).toBe('done');
      expect(r.state.errors).toBe(0);
      expect(r.state.strikes).toBe(0);
    }
  });

  it('en 1.500 partidas al azar nunca se atasca y se cumplen las reglas', () => {
    for (let seed = 1; seed <= 1500; seed++) {
      const rnd = createRng(seed * 7919).next;
      const { state, moves, history } = play(lvl, seed, random, rnd);
      // Termina siempre: ganada o perdida, nunca a medias.
      expect(['done', 'lost']).toContain(state.phase);
      expect(state.pending).toBeNull();
      for (const h of history.slice(0, -1)) expect(h.pending).not.toBeNull();
      // La alarma nunca pasa del máximo, y solo se pierde al llegar a él.
      for (const h of history) expect(h.strikes).toBeLessThanOrEqual(lvl.maxStrikes);
      if (state.phase === 'lost') expect(state.strikes).toBe(lvl.maxStrikes);
      else expect(state.strikes).toBeLessThan(lvl.maxStrikes);
      // Cada fallo puntuado es un error; los de enseñanza no cuentan en ninguno de los dos.
      expect(state.errors).toBeGreaterThanOrEqual(state.strikes);
      // El puntaje del servidor (rejuego) coincide solo si ganó, y nunca es negativo ni excesivo.
      if (state.phase === 'done') {
        const r = score(seed, moves, lvl.id);
        expect(r.score).toBe(scoreOf(state));
        expect(r.score).toBeGreaterThanOrEqual(0);
        expect(r.score).toBeLessThanOrEqual(state.scored * 100);
      } else {
        expect(() => score(seed, moves, lvl.id)).toThrow(InvalidMoveError);
      }
      // Repetible: misma semilla y jugadas, mismo estado.
      expect(stateHash(replay(lvl, seed, moves))).toBe(stateHash(state));
    }
  });

  it('la alarma de la defensa es independiente de la del ataque', () => {
    if (lvl.fixes.length === 0) return;
    // Ataque con maxStrikes-1 fallos, luego ya en defensa la cuenta empieza de nuevo.
    let state = newGame(lvl, 9);
    let slips = 0;
    while (state.phase === 'attack') {
      const { kind, list } = options(lvl, state);
      const enc = lvl.encounters.find((e) => e.id === state.pending!.refId)!;
      const wantSlip = slips < lvl.maxStrikes - 1 && !enc.teaching && list.some((o) => !o.right);
      const i = wantSlip ? list.findIndex((o) => !o.right) : list.findIndex((o) => o.right);
      if (wantSlip) slips++;
      state = step(lvl, state, pick(kind, list, i)).state;
      if (wantSlip && state.phase === 'attack') {
        const again = options(lvl, state);
        state = step(
          lvl,
          state,
          pick(
            again.kind,
            again.list,
            again.list.findIndex((o) => o.right),
          ),
        ).state;
      }
    }
    expect(state.phase).toBe('defense');
    expect(state.strikes).toBe(0);
  });
});

describe('alarma', () => {
  it('un fallo de enseñanza no cuenta, uno puntuado sí', () => {
    const lvl = LEVELS['a05']!;
    let s = newGame(lvl, 4);
    const teaching = lvl.encounters.find((e) => e.id === s.pending!.refId)!;
    expect(teaching.teaching).toBe(true);
    for (const c of teaching.cards.filter((c) => c.effect.kind === 'bounce'))
      s = step(lvl, s, { kind: 'card', id: c.id }).state;
    expect(s.strikes).toBe(0);
    expect(s.errors).toBe(0);
  });

  it('el último fallo pierde en el acto y marca en qué pasada', () => {
    const lvl = LEVELS['a05']!;
    const { state } = play(lvl, 2, worst, createRng(1).next);
    expect(state.phase).toBe('lost');
    expect(state.lostIn).toBe('attack');
    expect(state.errors).toBe(lvl.maxStrikes);
  });

  it('en la defensa, equivocarse con todos los arreglos falsos pierde la partida', () => {
    const lvl = LEVELS['a01']!;
    let s = newGame(lvl, 6);
    while (s.phase === 'attack') s = step(lvl, s, best(lvl, s, createRng(1).next)).state;
    expect(s.phase).toBe('defense');
    while (s.pending) s = step(lvl, s, worst(lvl, s, createRng(1).next)).state;
    expect(s.phase).toBe('lost');
    expect(s.lostIn).toBe('defense');
  });
});
