import { describe, expect, it } from 'vitest';
import {
  InvalidMoveError,
  MAX_MOVES,
  newGame,
  replay,
  step,
  stateHash,
  type Move,
} from './engine.js';
import type { Level } from './level.js';
import { LEVELS } from './levels.js';
import { score } from './score.js';

const level = LEVELS['a05']!;

/**
 * Juega eligiendo la opción correcta. Con `mistakes` > 0 se equivoca una vez por decisión hasta
 * llegar a ese número de errores en la pasada (así nunca pierde si `mistakes` < maxStrikes).
 */
function playOptimal(seed: number, mistakes = 0, lvl: Level = level): Move[] {
  const moves: Move[] = [];
  let state = newGame(lvl, seed);
  let usedInPass = 0;
  let lastKind = '';
  while (state.pending) {
    const p = state.pending;
    if (p.kind !== lastKind) usedInPass = 0;
    lastKind = p.kind;
    const wrong: string[] = [];
    let right = '';
    if (p.kind === 'card') {
      const enc = lvl.encounters.find((e) => e.id === p.refId)!;
      for (const c of enc.cards) {
        if (c.effect.kind === 'breach') right = c.id;
        else wrong.push(c.id);
      }
    } else {
      const fix = lvl.fixes.find((f) => f.id === p.refId)!;
      for (const o of fix.options) {
        if (o.correct) right = o.id;
        else wrong.push(o.id);
      }
    }
    const slip = usedInPass < mistakes && !state.pending.order.every((id) => id === right);
    if (slip) usedInPass++;
    const picks = [...(slip ? wrong.slice(0, 1) : []), right];
    for (const id of picks) {
      const m: Move = { kind: p.kind, id };
      moves.push(m);
      state = step(lvl, state, m).state;
    }
  }
  return moves;
}

describe('motor determinista', () => {
  it('misma semilla + mismas jugadas = mismo hash de estado final', () => {
    const moves = playOptimal(1234, 1);
    const a = replay(level, 1234, moves);
    const b = replay(level, 1234, moves);
    expect(a.phase).toBe('done');
    expect(stateHash(a)).toBe(stateHash(b));
  });
  it('la semilla cambia el orden de las cartas', () => {
    const orders = new Set<string>();
    for (let s = 0; s < 20; s++) orders.add(newGame(level, s).pending!.order.join(','));
    expect(orders.size).toBeGreaterThan(1);
  });
  it('el estado es JSON puro (serializable)', () => {
    const s = newGame(level, 5);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
  it('recorre ataque y luego defensa y termina', () => {
    const moves = playOptimal(9);
    // 5 cartas + 2 arreglos
    expect(moves.map((m) => m.kind)).toEqual([
      'card',
      'card',
      'card',
      'card',
      'card',
      'fix',
      'fix',
    ]);
    expect(replay(level, 9, moves).phase).toBe('done');
  });
  it('un error descarta la carta, resta y deja repetir el tramo', () => {
    const s0 = newGame(level, 11);
    const p = s0.pending!;
    const enc = level.encounters.find((e) => e.id === p.refId)!;
    const bounce = enc.cards.find((c) => c.effect.kind === 'bounce')!;
    const { state, outcome } = step(level, s0, { kind: 'card', id: bounce.id });
    expect(outcome.correct).toBe(false);
    expect(outcome.text.length).toBeGreaterThan(0);
    expect(state.nodeId).toBe(s0.nodeId);
    expect(state.pending!.disabled).toEqual([bounce.id]);
    expect(() => step(level, state, { kind: 'card', id: bounce.id })).toThrow(InvalidMoveError);
  });
  it('el encuentro de enseñanza no resta ni suma', () => {
    const s0 = newGame(level, 11);
    const enc = level.encounters.find((e) => e.id === s0.pending!.refId)!;
    expect(enc.teaching).toBe(true);
    const bounce = enc.cards.find((c) => c.effect.kind === 'bounce')!;
    const { state } = step(level, s0, { kind: 'card', id: bounce.id });
    expect(state.errors).toBe(0);
    const right = enc.cards.find((c) => c.effect.kind === 'breach')!;
    expect(step(level, state, { kind: 'card', id: right.id }).state.scored).toBe(0);
  });
  it('rechaza jugadas inválidas', () => {
    const s0 = newGame(level, 3);
    expect(() => step(level, s0, { kind: 'fix', id: 'x' })).toThrow(InvalidMoveError);
    expect(() => step(level, s0, { kind: 'card', id: 'no-existe' })).toThrow(InvalidMoveError);
    const done = replay(level, 3, playOptimal(3));
    expect(() => step(level, done, { kind: 'card', id: 'x' })).toThrow(InvalidMoveError);
  });
  it('rechaza más de 500 jugadas', () => {
    const many = Array.from({ length: MAX_MOVES + 1 }, () => ({ kind: 'card', id: 'x' }) as Move);
    expect(() => replay(level, 1, many)).toThrow(InvalidMoveError);
  });
});

describe('todos los niveles registrados', () => {
  for (const lvl of Object.values(LEVELS)) {
    it(`${lvl.id}: se completa, es repetible y el puntaje coincide`, () => {
      const moves = playOptimal(31337, 1, lvl);
      const a = replay(lvl, 31337, moves);
      expect(a.phase).toBe('done');
      expect(stateHash(a)).toBe(stateHash(replay(lvl, 31337, moves)));
      expect(score(31337, moves, lvl.id).score).toBeGreaterThan(0);
    });
  }
});

describe('nivel sin pasada de defensa', () => {
  // El motor sigue admitiendo niveles solo de ataque (datos, no lógica por nivel): se prueba con a03 sin sus arreglos.
  const base = LEVELS['a03']!;
  const lvl = {
    ...base,
    fixes: [],
    nodes: base.nodes.map((n) => ({
      id: n.id,
      name: n.name,
      ...(n.encounterId ? { encounterId: n.encounterId } : {}),
    })),
  };
  it('termina al acabar el ataque y no pide arreglos', () => {
    const moves = playOptimal(5, 0, lvl);
    expect(moves.every((m) => m.kind === 'card')).toBe(true);
    expect(replay(lvl, 5, moves).phase).toBe('done');
  });
});

describe('a03 con pasada de defensa', () => {
  it('pide un arreglo en el nodo CI y puntúa la partida perfecta', () => {
    const lvl = LEVELS['a03']!;
    expect(lvl.fixes).toHaveLength(1);
    const moves = playOptimal(5, 0, lvl);
    expect(moves.some((m) => m.kind === 'fix')).toBe(true);
    expect(replay(lvl, 5, moves).phase).toBe('done');
    expect(score(5, moves, 'a03').errors).toBe(0);
  });
});

describe('puntaje', () => {
  it('partida perfecta: 6 decisiones puntuadas (la de enseñanza no cuenta)', () => {
    const r = score(7, playOptimal(7), 'a05');
    expect(r.errors).toBe(0);
    expect(r.correct).toBe(6);
    expect(r.score).toBe(600);
  });
  it('cada error resta; el puntaje no baja de cero', () => {
    const r = score(7, playOptimal(7, 2), 'a05');
    expect(r.errors).toBeGreaterThan(0);
    expect(r.score).toBe(600 - 40 * r.errors);
    const worst = score(7, playOptimal(7, level.maxStrikes - 1), 'a05');
    expect(worst.score).toBeGreaterThanOrEqual(0);
  });
  it('es puro: cliente y servidor obtienen lo mismo', () => {
    const moves = playOptimal(77, 1);
    expect(score(77, moves, 'a05')).toEqual(score(77, moves, 'a05'));
  });
  it('rechaza partida incompleta y nivel desconocido (incluido __proto__)', () => {
    expect(() => score(1, playOptimal(1).slice(0, 3), 'a05')).toThrow(InvalidMoveError);
    expect(() => score(1, [], 'zzz')).toThrow(InvalidMoveError);
    expect(() => score(1, [], '__proto__')).toThrow(InvalidMoveError);
    expect(() => score(1, [], 'constructor')).toThrow(InvalidMoveError);
  });
});
