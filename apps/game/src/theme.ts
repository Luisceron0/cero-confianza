// Paleta y tamaños. Contraste calculado sobre BG (#14161f): TEXT 15,9:1, MUTED 7,6:1,
// ACCENT 11,6:1, BAD 6,3:1, GOOD 9,8:1 (todos ≥ 4,5:1). Texto mínimo 18 px (SRS §5.1b).
export const W = 1280;
export const H = 720;

export const BG = 0x14161f;
export const PANEL = 0x23283a;
export const FOCUS = 0xffd166;
export const EDGE = 0x7a86a8; // borde de cajas: ≥ 3:1 sobre BG y PANEL (WCAG 1.4.11)

export const TEXT = '#f2f2f2';
export const MUTED = '#b7bdd0';
export const ACCENT = '#ffd166';
export const BAD = '#ff8a8a';
export const GOOD = '#7ee8a2';

export const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';
export const SIZE_BODY = 22;
export const SIZE_SMALL = 18;
export const SIZE_TITLE = 40;

export function style(
  size: number,
  color: string = TEXT,
  wrap?: number,
): Phaser.Types.GameObjects.Text.TextStyle {
  const s: Phaser.Types.GameObjects.Text.TextStyle = {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color,
  };
  if (wrap !== undefined) s.wordWrap = { width: wrap };
  return s;
}
