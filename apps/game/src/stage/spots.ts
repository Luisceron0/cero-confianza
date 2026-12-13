// Zonas clicables de cada escenario, en coordenadas relativas al objeto (origen = centro sobre el piso;
// arriba es negativo), como en props.ts. Las ids válidas las fija STAGE_SPOTS en el núcleo.
import type { STAGE_SPOTS } from '@cero-confianza/core';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SPOT_RECTS: {
  [S in keyof typeof STAGE_SPOTS]: Record<(typeof STAGE_SPOTS)[S][number], Rect>;
} = {
  login: {
    puesto: { x: -104, y: -120, w: 84, h: 120 },
    barrera: { x: 0, y: -112, w: 92, h: 112 },
  },
  cortina: {
    cortina: { x: -96, y: -190, w: 192, h: 160 },
  },
  casilleros: {
    'casillero-101': { x: -118, y: -150, w: 76, h: 150 },
    'casillero-102': { x: -38, y: -150, w: 76, h: 150 },
    'casillero-103': { x: 42, y: -150, w: 76, h: 150 },
  },
  torniquete: {
    barrera: { x: -34, y: -112, w: 90, h: 112 },
    pantalla: { x: -70, y: -186, w: 140, h: 48 },
  },
};

export const spotRect = (stage: string, spot: string): Rect | undefined =>
  (SPOT_RECTS as Record<string, Record<string, Rect> | undefined>)[stage]?.[spot];
