// Coreografías como datos puros (sin Phaser): qué hace la vulnerabilidad en cada jugada.
// x absoluta en el escenario; y relativa al piso (negativo = arriba).
import type { Motion, StageId } from '@cero-confianza/core';

export const HOME_X = 250;
export const PROP_X = 640;
export const EXIT_X = 1060;

export type Cue =
  | 'open'
  | 'bump'
  | 'grab'
  | 'shield'
  | 'happy'
  | 'dizzy'
  | 'normal'
  | 'disguise'
  | 'tag-own'
  | 'tag-other';

export interface Step {
  to?: {
    x?: number;
    y?: number;
    scale?: number;
    scaleX?: number;
    scaleY?: number;
    angle?: number;
    alpha?: number;
  };
  ms: number;
  ease?: string;
  /** Efecto que ocurre al empezar el paso. */
  cue?: Cue;
}

/** `slip`: arreglo falso, la vulnerabilidad vuelve a pasar. `crash`: arreglo correcto, se estrella. */
export type Act = Motion | 'slip' | 'crash';

const NEAR = PROP_X - 165;
const FAR = PROP_X + 175;
const squash: Step = { to: { scaleX: 1.2, scaleY: 0.78 }, ms: 110, ease: 'Quad.easeOut' };
const rest: Step = { to: { scaleX: 1, scaleY: 1 }, ms: 90 };
const leave: Step = { to: { x: EXIT_X, y: 0 }, ms: 380, ease: 'Quad.easeIn', cue: 'happy' };
const hold = (ms: number, cue?: Cue): Step => (cue ? { ms, cue } : { ms });

/** Punto por el que se cuela en los objetos que "absorben" a la vulnerabilidad. */
const MERGE_AT: Partial<Record<StageId, { x: number; y: number }>> = {
  consulta: { x: 65, y: -122 },
  maquina: { x: -30, y: -172 },
};

export function choreography(act: Act, stage: StageId): Step[] {
  switch (act) {
    case 'around':
      return [
        { to: { x: NEAR }, ms: 320, ease: 'Sine.easeInOut' },
        squash,
        {
          to: { x: PROP_X, y: -212, scaleX: 0.9, scaleY: 1.12 },
          ms: 320,
          ease: 'Quad.easeOut',
          cue: 'open',
        },
        { to: { x: FAR, y: 0 }, ms: 300, ease: 'Quad.easeIn' },
        squash,
        rest,
        leave,
      ];
    case 'disguise':
      return [
        { to: { x: NEAR }, ms: 360, ease: 'Sine.easeInOut' },
        hold(480, 'disguise'),
        { to: { angle: 6 }, ms: 160, cue: 'open' },
        { to: { x: FAR, angle: 0 }, ms: 620, ease: 'Sine.easeInOut' },
        leave,
      ];
    case 'through':
      return [
        { to: { x: NEAR }, ms: 360, ease: 'Sine.easeInOut' },
        hold(320, 'open'),
        { to: { x: FAR }, ms: 560, ease: 'Sine.easeInOut' },
        leave,
      ];
    case 'ride':
      return [
        { to: { x: NEAR }, ms: 300, ease: 'Sine.easeInOut' },
        { to: { x: PROP_X - 70, y: -190, scale: 0.6 }, ms: 360, ease: 'Quad.easeOut' },
        { to: { x: PROP_X, y: -104, scale: 0.35 }, ms: 260, ease: 'Quad.easeIn', cue: 'open' },
        hold(300),
        { to: { x: FAR, y: 0, scale: 1 }, ms: 420, ease: 'Quad.easeOut' },
        leave,
      ];
    case 'merge': {
      const at = MERGE_AT[stage] ?? { x: 0, y: -120 };
      return [
        { to: { x: NEAR }, ms: 300, ease: 'Sine.easeInOut' },
        { to: { x: PROP_X + at.x, y: -206, scale: 0.55 }, ms: 380, ease: 'Quad.easeOut' },
        { to: { y: at.y }, ms: 200, ease: 'Quad.easeIn' },
        hold(420, 'open'),
        { to: { x: FAR, y: 0, scale: 1 }, ms: 380, ease: 'Quad.easeOut' },
        leave,
      ];
    }
    case 'swap':
      return [
        { to: { x: NEAR }, ms: 340, ease: 'Sine.easeInOut', cue: 'tag-own' },
        hold(420),
        { to: { scaleX: 0.1 }, ms: 110 },
        { to: { scaleX: 1 }, ms: 110, cue: 'tag-other' },
        hold(380, 'open'),
        { to: { x: FAR }, ms: 480, ease: 'Sine.easeInOut' },
        leave,
      ];
    case 'grab':
      return [
        { to: { x: PROP_X - 120 }, ms: 420, ease: 'Sine.easeInOut' },
        hold(340, 'open'),
        hold(380, 'grab'),
        { to: { x: FAR }, ms: 460, ease: 'Sine.easeInOut' },
        leave,
      ];
    case 'front':
      return [
        { to: { x: HOME_X - 40, scaleX: 1.1, scaleY: 0.9 }, ms: 160, ease: 'Quad.easeOut' },
        { to: { x: PROP_X - 120, scaleX: 1, scaleY: 1 }, ms: 260, ease: 'Quad.easeIn' },
        { to: { scaleX: 0.7, scaleY: 1.2 }, ms: 70, cue: 'bump' },
        {
          to: { x: 400, y: -60, angle: -24, scaleX: 1, scaleY: 1 },
          ms: 200,
          ease: 'Quad.easeOut',
          cue: 'dizzy',
        },
        { to: { x: HOME_X, y: 0, angle: 0 }, ms: 260, ease: 'Bounce.easeOut' },
      ];
    case 'repeat':
      return [
        { to: { x: PROP_X - 120 }, ms: 280, ease: 'Quad.easeIn' },
        { to: { x: NEAR - 10 }, ms: 120, cue: 'bump' },
        { to: { x: PROP_X - 120 }, ms: 110 },
        { to: { x: NEAR - 10 }, ms: 120, cue: 'bump' },
        { to: { x: PROP_X - 120 }, ms: 110 },
        { to: { x: HOME_X }, ms: 420, ease: 'Quad.easeOut', cue: 'bump' },
      ];
    case 'shrink':
      return [
        { to: { scale: 0.5, alpha: 0.45 }, ms: 260 },
        { to: { x: PROP_X - 110 }, ms: 420, ease: 'Sine.easeInOut' },
        hold(160, 'bump'),
        { to: { x: HOME_X }, ms: 380, ease: 'Sine.easeInOut' },
        { to: { scale: 1, alpha: 1 }, ms: 160, ease: 'Back.easeOut' },
      ];
    case 'wait':
      return [
        { to: { x: NEAR }, ms: 360, ease: 'Sine.easeInOut' },
        { to: { angle: -7 }, ms: 260 },
        { to: { angle: 7 }, ms: 300 },
        { to: { angle: 0 }, ms: 160, cue: 'bump' },
        { to: { x: HOME_X }, ms: 380, ease: 'Sine.easeInOut' },
      ];
    case 'home':
      return [
        { to: { x: NEAR }, ms: 420, ease: 'Sine.easeInOut' },
        { to: { scaleX: -1 }, ms: 160 },
        { to: { x: HOME_X }, ms: 460, ease: 'Sine.easeInOut' },
        { to: { scaleX: 1 }, ms: 140 },
      ];
    case 'slip':
      return [
        { to: { x: NEAR }, ms: 280, ease: 'Sine.easeInOut' },
        hold(180, 'open'),
        { to: { x: EXIT_X }, ms: 620, ease: 'Sine.easeInOut', cue: 'happy' },
        hold(260),
        { to: { alpha: 0 }, ms: 120 },
        { to: { x: HOME_X }, ms: 10 },
        { to: { alpha: 1 }, ms: 160, cue: 'normal' },
      ];
    case 'crash':
      return [
        { to: { x: HOME_X - 50, scaleX: 1.15, scaleY: 0.85 }, ms: 240, ease: 'Quad.easeOut' },
        { to: { x: PROP_X - 150, scaleX: 1.1, scaleY: 0.92 }, ms: 260, ease: 'Quad.easeIn' },
        { to: { scaleX: 0.5, scaleY: 1.3 }, ms: 90, cue: 'shield' },
        {
          to: { x: 400, y: -90, angle: -200, scaleX: 1, scaleY: 1 },
          ms: 320,
          ease: 'Quad.easeOut',
          cue: 'dizzy',
        },
        { to: { x: 330, y: 0, angle: -360 }, ms: 300, ease: 'Bounce.easeOut' },
        hold(260),
      ];
  }
}

export const duration = (steps: Step[]) => steps.reduce((a, s) => a + s.ms, 0);

/** Posición final tras aplicar todos los pasos: la usa el salto de animación. */
export function endX(steps: Step[]): number {
  return steps.reduce((x, s) => s.to?.x ?? x, HOME_X);
}
