// Dirección visual: un edificio de noche visto en corte. Cada nodo del sistema es una habitación;
// la vulnerabilidad es lo único coral y deja rastro por donde pasa. Contraste en contrast.test.ts.
export const W = 1280;
export const H = 720;
/** El lienzo se dibuja a 1920×1080 y las escenas siguen usando coordenadas de 1280×720. */
export const RENDER = 1.5;

export const BG = 0x141b34;
export const PANEL = 0x222c4f;
export const PANEL_OFF = 0x181f3a;
export const FOCUS = 0xffd166;
export const EDGE = 0x7a86a8; // borde de cajas: ≥ 3:1 sobre BG y PANEL (WCAG 1.4.11)

// Habitaciones
export const WALL = 0xd3e5f3;
export const FLOOR = 0x9fbdd6;
export const WALL_DARK = 0x2c3862; // aún sin visitar: luz apagada
export const FLOOR_DARK = 0x222c50;
export const WALL_BROKEN = 0xf7cfc7;
export const FLOOR_BROKEN = 0xe3a79c;
export const WALL_FIXED = 0xc9ecd6;
export const FLOOR_FIXED = 0x93cbaa;
export const INK = 0x25305a;
export const INK_TEXT = '#25305a';
export const CORAL = 0xd9321f;
export const STEEL = 0x5f86a8;
export const TEAL = 0x23807c;
export const WHITE = 0xffffff;

export const TEXT = '#f4f1e8';
export const MUTED = '#aeb6d3';
export const ACCENT = '#ffd166';
export const BAD = '#ff9a8c';
export const GOOD = '#8be3ae';

export const FONT =
  '"Atkinson Hyperlegible Next Variable", system-ui, "Segoe UI", Arial, sans-serif';
export const SIZE_BODY = 22;
export const SIZE_SMALL = 18;
export const SIZE_TITLE = 40;

export function style(
  size: number,
  color: string = TEXT,
  wrap?: number,
  weight = 450,
): Phaser.Types.GameObjects.Text.TextStyle {
  const s: Phaser.Types.GameObjects.Text.TextStyle = {
    fontFamily: FONT,
    // En canvas el peso va dentro de fontStyle; con fuente variable acepta cualquier valor.
    fontStyle: String(weight),
    fontSize: `${size}px`,
    color,
    resolution: 2,
  };
  if (wrap !== undefined) s.wordWrap = { width: wrap };
  return s;
}

/** Cámara común: coordenadas lógicas de 1280×720 sobre el lienzo de mayor resolución. */
export function setupCamera(scene: Phaser.Scene): void {
  scene.cameras.main
    .setBackgroundColor(BG)
    .setZoom(RENDER)
    .centerOn(W / 2, H / 2);
}
