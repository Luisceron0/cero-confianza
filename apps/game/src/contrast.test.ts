import { describe, expect, it } from 'vitest';
import { ACCENT, BAD, BG, EDGE, FOCUS, GOOD, MUTED, PANEL, TEXT } from './theme.js';

// Luminancia relativa y razón de contraste de WCAG 2.x.
function lum(hex: number): number {
  const ch = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (ch[0] ?? 0) + 0.7152 * (ch[1] ?? 0) + 0.0722 * (ch[2] ?? 0);
}
const num = (css: string) => parseInt(css.slice(1), 16);
function ratio(a: number, b: number): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

describe('contraste (WCAG)', () => {
  const texts: [string, string][] = [
    ['TEXT', TEXT],
    ['MUTED', MUTED],
    ['ACCENT', ACCENT],
    ['BAD', BAD],
    ['GOOD', GOOD],
  ];
  for (const [name, color] of texts) {
    for (const [bgName, bg] of [
      ['BG', BG],
      ['PANEL', PANEL],
    ] as const) {
      it(`${name} sobre ${bgName} ≥ 4,5:1`, () => {
        expect(ratio(num(color), bg)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it('el foco y el borde de las cajas contrastan ≥ 3:1 con el fondo (componentes de UI)', () => {
    expect(ratio(FOCUS, BG)).toBeGreaterThanOrEqual(3);
    expect(ratio(EDGE, BG)).toBeGreaterThanOrEqual(3);
  });
});
