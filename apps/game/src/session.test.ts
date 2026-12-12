import { describe, expect, it } from 'vitest';
import { score } from '@cero-confianza/core';
import { choose, getSession, nodeStatuses, pathOf, startSession } from './session.js';

function playToEnd(seed: number) {
  const s = startSession('a05', seed);
  while (s.state.pending) {
    const p = s.state.pending;
    const id =
      p.kind === 'card'
        ? s.level.encounters
            .find((e) => e.id === p.refId)!
            .cards.find((c) => c.effect.kind === 'breach')!.id
        : s.level.fixes.find((f) => f.id === p.refId)!.options.find((o) => o.correct)!.id;
    choose({ kind: p.kind, id });
  }
  return s;
}

describe('session', () => {
  it('una partida completa coincide con el puntaje recalculado del núcleo (lo que hará el servidor)', () => {
    const s = playToEnd(2026);
    expect(s.state.phase).toBe('done');
    expect(score(2026, s.moves, 'a05').score).toBe(600);
  });
  it('reiniciar crea un estado nuevo', () => {
    playToEnd(1);
    const again = startSession('a05', 1);
    expect(again.moves).toEqual([]);
    expect(getSession().state.phase).toBe('attack');
  });
  it('estados de nodo: el actual y los vulnerados', () => {
    const s = startSession('a05', 5);
    expect(nodeStatuses(s).get('formulario')).toBe('current');
    expect(nodeStatuses(s).get('borde')).toBe('active');
    expect(pathOf(s.level)).toHaveLength(6);
  });
  it('rechaza nivel desconocido', () => {
    expect(() => startSession('__proto__')).toThrow();
  });
});
