import { describe, expect, it } from 'vitest';
import { createRng, shuffle } from './prng.js';

describe('createRng', () => {
  it('es determinista por semilla', () => {
    const a = createRng(42);
    const b = createRng(42);
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });
  it('semillas distintas dan secuencias distintas', () => {
    expect(createRng(1).next()).not.toBe(createRng(2).next());
  });
  it('nextInt queda en [0, n)', () => {
    const r = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = r.nextInt(5);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(5);
    }
  });
  it('se puede reanudar desde el estado serializado', () => {
    const a = createRng(9);
    a.next();
    const b = createRng(a.state());
    expect(b.next()).toBe(a.next());
  });
});

describe('shuffle (Fisher-Yates)', () => {
  it('no muta la entrada y conserva los elementos', () => {
    const input = ['a', 'b', 'c', 'd'];
    const out = shuffle(input, createRng(3));
    expect(input).toEqual(['a', 'b', 'c', 'd']);
    expect([...out].sort()).toEqual(input);
  });

  // RF-002: 4 cartas, 24.000 barajados, 24 permutaciones, 23 g.l., p < 0,01 -> crítico 41,6.
  it('es uniforme: chi-cuadrado de las 24 permutaciones < 41,6', () => {
    const rng = createRng(20261212);
    const counts = new Map<string, number>();
    const N = 24000;
    for (let i = 0; i < N; i++) {
      const key = shuffle([0, 1, 2, 3], rng).join('');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(24);
    const expected = N / 24;
    let chi = 0;
    for (const c of counts.values()) chi += (c - expected) ** 2 / expected;
    expect(chi).toBeLessThan(41.6);
  });

  // Control positivo: la prueba debe detectar un barajado sesgado (si no, no prueba nada).
  it('control positivo: detecta un barajado sesgado', () => {
    const rng = createRng(1);
    const counts = new Map<string, number>();
    const N = 24000;
    for (let i = 0; i < N; i++) {
      const a = [0, 1, 2, 3];
      for (let k = 0; k < a.length; k++) {
        const j = rng.nextInt(a.length); // variante ingenua conocida como sesgada
        [a[k], a[j]] = [a[j] as number, a[k] as number];
      }
      const key = a.join('');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const expected = N / 24;
    let chi = 0;
    for (const c of counts.values()) chi += (c - expected) ** 2 / expected;
    expect(chi).toBeGreaterThan(41.6);
  });
});
