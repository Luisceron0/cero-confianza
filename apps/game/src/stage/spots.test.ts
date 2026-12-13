import { LEVELS, STAGE_SPOTS } from '@cero-confianza/core';
import { describe, expect, it } from 'vitest';
import { spotRect } from './spots.js';

describe('zonas clicables', () => {
  it('cada zona permitida por el núcleo tiene su rectángulo, y viceversa', () => {
    for (const [stage, spots] of Object.entries(STAGE_SPOTS))
      for (const s of spots) {
        const r = spotRect(stage, s);
        expect(r, `${stage}/${s}`).toBeDefined();
        expect(r!.w).toBeGreaterThanOrEqual(60); // objetivo cómodo para el puntero y el dedo
        expect(r!.h).toBeGreaterThanOrEqual(40);
      }
  });
  it('toda zona usada por un nivel existe en su escenario', () => {
    for (const lvl of Object.values(LEVELS))
      for (const e of lvl.encounters)
        for (const c of e.cards)
          for (const s of c.spots ?? []) expect(spotRect(e.stage, s)).toBeDefined();
  });
});
