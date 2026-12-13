import { BOUNCE_MOTIONS, BREACH_MOTIONS, LEVELS, STAGE_IDS } from '@cero-confianza/core';
import { describe, expect, it } from 'vitest';
import { choreography, duration, endX, EXIT_X, HOME_X } from './choreography.js';

describe('coreografías', () => {
  it('toda jugada correcta cruza la habitación y toda incorrecta vuelve al inicio', () => {
    for (const stage of STAGE_IDS) {
      for (const m of BREACH_MOTIONS) expect(endX(choreography(m, stage)), m).toBe(EXIT_X);
      for (const m of BOUNCE_MOTIONS) expect(endX(choreography(m, stage)), m).toBe(HOME_X);
      expect(endX(choreography('slip', stage))).toBe(HOME_X);
      expect(endX(choreography('crash', stage))).toBeLessThan(EXIT_X);
    }
  });

  it('ninguna dura más de 2,6 s ni termina con la figura deformada', () => {
    for (const act of [...BREACH_MOTIONS, ...BOUNCE_MOTIONS, 'slip', 'crash'] as const) {
      const steps = choreography(act, 'consulta');
      expect(duration(steps), act).toBeLessThanOrEqual(2600);
      const end = { scaleX: 1, scaleY: 1, alpha: 1, angle: 0, y: 0 };
      for (const { to } of steps) {
        if (!to) continue;
        const { scale, ...others } = to;
        if (scale !== undefined) Object.assign(end, { scaleX: scale, scaleY: scale });
        Object.assign(end, others);
      }
      expect({ ...end, x: 0, angle: end.angle % 360 === 0 ? 0 : end.angle }, act).toEqual({
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
        angle: 0,
        y: 0,
        x: 0,
      });
    }
  });

  it('solo las jugadas que pasan abren la defensa', () => {
    const opens = (a: Parameters<typeof choreography>[0]) =>
      choreography(a, 'lista').some((s) => s.cue === 'open');
    for (const m of BREACH_MOTIONS) expect(opens(m), m).toBe(true);
    for (const m of BOUNCE_MOTIONS) expect(opens(m), m).toBe(false);
    expect(opens('slip')).toBe(true);
    expect(opens('crash')).toBe(false);
  });

  it('cada encuentro tiene su propio objeto dentro del nivel', () => {
    for (const l of Object.values(LEVELS)) {
      const stages = l.encounters.map((e) => e.stage);
      expect(new Set(stages).size).toBe(stages.length);
    }
  });
});
