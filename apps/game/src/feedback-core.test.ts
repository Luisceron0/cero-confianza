import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clampSettings,
  FlashLimiter,
  HitStop,
  MAX_HIT_STOP_MS,
  planFeedback,
  type FeedbackSettings,
} from './feedback-core.js';
import { nextShake } from './settings.js';

const on: FeedbackSettings = { shake: 1, reduceFlashes: false };

describe('planFeedback', () => {
  it('pequeño no sacude, no destella y no deja partículas', () => {
    expect(planFeedback('small', on, 0, new FlashLimiter())).toEqual({
      shake: 0,
      flash: false,
      particles: 0,
      hitStopMs: 0,
    });
  });
  it('medio: destello, 6 a 12 partículas y sacudida leve', () => {
    const p = planFeedback('medium', on, 0, new FlashLimiter());
    expect(p.flash).toBe(true);
    expect(p.particles).toBeGreaterThanOrEqual(6);
    expect(p.particles).toBeLessThanOrEqual(12);
    expect(p.shake).toBeGreaterThan(0);
    expect(p.shake).toBeLessThan(1);
  });
  it('grande: sacudida completa y hit-stop ≤ 0,15 s', () => {
    const p = planFeedback('large', on, 0, new FlashLimiter());
    expect(p.shake).toBe(1);
    expect(p.hitStopMs).toBeGreaterThan(0);
    expect(p.hitStopMs).toBeLessThanOrEqual(MAX_HIT_STOP_MS);
  });
  it('el ajuste de sacudida escala la amplitud (0 % la anula)', () => {
    expect(planFeedback('large', { ...on, shake: 0.5 }, 0, new FlashLimiter()).shake).toBe(0.5);
    expect(planFeedback('large', { ...on, shake: 0 }, 0, new FlashLimiter()).shake).toBe(0);
  });
  it('"reducir destellos" elimina todo destello', () => {
    const l = new FlashLimiter();
    for (let i = 0; i < 10; i++)
      expect(planFeedback('large', { ...on, reduceFlashes: true }, i * 400, l).flash).toBe(false);
  });
  it('nunca más de 3 destellos por segundo (WCAG 2.3.1), también con eventos muy seguidos', () => {
    const l = new FlashLimiter();
    const flashes: number[] = [];
    for (let t = 0; t < 3000; t += 50) if (planFeedback('large', on, t, l).flash) flashes.push(t);
    for (let i = 0; i < flashes.length; i++) {
      const inWindow = flashes.filter((f) => f >= flashes[i]! && f < flashes[i]! + 1000);
      expect(inWindow.length).toBeLessThanOrEqual(3);
    }
    expect(flashes.length).toBeGreaterThanOrEqual(6); // se vuelve a permitir pasado el segundo
  });
});

describe('ajustes', () => {
  it('clampSettings acota y rechaza basura', () => {
    expect(clampSettings({ shake: 5 }).shake).toBe(1);
    expect(clampSettings({ shake: -2 }).shake).toBe(0);
    expect(clampSettings({ shake: Number.NaN }).shake).toBe(1);
    expect(clampSettings({ reduceFlashes: 'sí' as never }).reduceFlashes).toBe(false);
  });
  it('la sacudida cicla 100 → 50 → 0 → 100', () => {
    expect(nextShake(1)).toBe(0.5);
    expect(nextShake(0.5)).toBe(0);
    expect(nextShake(0)).toBe(1);
  });
});

describe('HitStop (tiempo real)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('un golpe congela y luego restaura la escala a 1', () => {
    const scales: number[] = [];
    const h = new HitStop(
      (s) => scales.push(s),
      () => Date.now(),
    );
    h.start(120);
    expect(scales).toEqual([0]);
    vi.advanceTimersByTime(130);
    expect(scales.at(-1)).toBe(1);
  });
  it('dos eventos separados 30 ms dejan la escala de tiempo en 1,0', () => {
    let scale = 1;
    const h = new HitStop(
      (s) => (scale = s),
      () => Date.now(),
    );
    h.start(120);
    vi.advanceTimersByTime(30);
    h.start(120);
    expect(scale).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(scale).toBe(1);
  });
  it('el total congelado nunca supera el tope aunque lleguen muchos golpes', () => {
    let scale = 1;
    const h = new HitStop(
      (s) => (scale = s),
      () => Date.now(),
    );
    h.start(500); // se recorta a 150
    vi.advanceTimersByTime(MAX_HIT_STOP_MS + 20);
    expect(scale).toBe(1);
  });
  it('dispose siempre devuelve el juego a la velocidad normal', () => {
    let scale = 1;
    const h = new HitStop(
      (s) => (scale = s),
      () => Date.now(),
    );
    h.start(120);
    h.dispose();
    expect(scale).toBe(1);
  });
});
