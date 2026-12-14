import Phaser from 'phaser';
import { announce, speak } from './announce.js';
import { currentScore, getSession } from './session.js';
import {
  ACCENT,
  BAD,
  EDGE,
  FOCUS,
  MUTED,
  PANEL,
  PANEL_OFF,
  SIZE_BODY,
  SIZE_SMALL,
  fitWidth,
  style,
  TEXT,
} from './theme.js';

export interface ChoiceItem {
  label: string;
}

export interface ChoiceArea {
  x: number;
  y: number;
  width: number;
  /** Columnas de la cuadrícula. */
  cols: number;
  /** Espacio libre arriba de cada tarjeta para una ilustración. */
  artHeight?: number;
  /** Borde inferior permitido: si las tarjetas no caben, el texto baja hasta 18 px. */
  maxBottom?: number;
  onFocus?: (index: number) => void;
}

export interface ChoiceList {
  /** Marca una opción como descartada (ícono X + etiqueta, no solo color). */
  disable(index: number): void;
  enabledCount(): number;
  /** Texto de la opción enfocada, para anunciarlo junto al resto de la pantalla. */
  describeFocus(): string;
  /** Elige la opción como si se hubiera pulsado su tarjeta (clic en un objeto del escenario). */
  pick(index: number): void;
  /** Mueve el foco a una opción disponible. */
  focusItem(index: number): void;
  /** Índice de la opción con el foco. */
  focused(): number;
  destroy(): void;
  /** Centro de la zona de ilustración de cada tarjeta. */
  art: readonly { x: number; y: number }[];
}

const GAP = 12;
const PAD = 14;
const BADGE = 46;
const OFF = 'Descartada: ';

/**
 * Tarjetas con foco siempre visible: marco grueso amarillo + número resaltado (no depende solo del
 * color). Teclado: flechas, 1-9, Enter/Espacio. También ratón. Contenido solo como texto.
 */
export function createChoiceList(
  scene: Phaser.Scene,
  items: readonly ChoiceItem[],
  area: ChoiceArea,
  onChoose: (index: number) => void,
): ChoiceList {
  const disabled = new Set<number>();
  const boxes: Phaser.GameObjects.Rectangle[] = [];
  const badges: Phaser.GameObjects.Graphics[] = [];
  const numbers: Phaser.GameObjects.Text[] = [];
  const texts: Phaser.GameObjects.Text[] = [];
  const art: { x: number; y: number }[] = [];
  const artH = area.artHeight ?? 0;
  const { cols } = area;
  const w = (area.width - GAP * (cols - 1)) / cols;
  const wrap = w - PAD * 2 - BADGE;

  // La altura se reserva con el texto más largo posible (descartada) para que nada salte.
  const made = items.map((item) => {
    const t = scene.add.text(0, 0, artH ? item.label : OFF + item.label, style(20, TEXT, wrap));
    const h = t.height;
    return { t: t.setText(item.label), h };
  });
  // Si las tarjetas no caben (textos largos u otra tipografía), el cuerpo baja hasta el mínimo legible.
  const measure = () =>
    made.forEach((m, i) => {
      const label = items[i]?.label ?? '';
      m.h = m.t.setText(artH ? label : OFF + label).height;
      m.t.setText(label);
    });
  const rowsBottom = () => {
    let total = area.y;
    for (let row = 0; row * cols < items.length; row++)
      total +=
        Math.max(...made.slice(row * cols, row * cols + cols).map((c) => c.h)) +
        PAD * 2 +
        artH +
        GAP;
    return total - GAP;
  };
  for (let size = 20; size > 18 && area.maxBottom && rowsBottom() > area.maxBottom;) {
    size--;
    made.forEach((m) => m.t.setFontSize(size));
    measure();
  }
  let y = area.y;
  for (let row = 0; row * cols < items.length; row++) {
    const cells = made.slice(row * cols, row * cols + cols);
    const h = Math.max(...cells.map((c) => c.h)) + PAD * 2 + artH;
    cells.forEach(({ t }, c) => {
      const i = row * cols + c;
      const x = area.x + c * (w + GAP);
      const box = scene.add
        .rectangle(x, y, w, h, PANEL)
        .setOrigin(0, 0)
        .setStrokeStyle(2, EDGE)
        .setInteractive({ useHandCursor: true });
      box.on('pointerover', () => !disabled.has(i) && setFocus(i));
      box.on('pointerdown', () => choose(i));
      const midY = y + artH + (h - artH) / 2;
      t.setPosition(x + PAD + BADGE, midY).setOrigin(0, 0.5);
      badges.push(scene.add.graphics().setPosition(x + PAD + 15, midY));
      numbers.push(
        scene.add
          .text(x + PAD + 15, midY, String(i + 1), style(SIZE_SMALL, TEXT, undefined, 700))
          .setOrigin(0.5),
      );
      scene.children.bringToTop(t);
      boxes.push(box);
      texts.push(t);
      art.push({ x: x + w / 2, y: y + artH / 2 });
    });
    y += h + GAP;
  }

  let focus = 0;
  const describe = (i: number) =>
    speak(
      `Opción ${i + 1} de ${items.length}.`,
      items[i]?.label ?? '',
      disabled.has(i) ? 'Descartada.' : '',
    );

  function paintBadge(i: number) {
    const g = badges[i]?.clear();
    if (!g) return;
    const on = i === focus && !disabled.has(i);
    if (disabled.has(i)) {
      g.lineStyle(4, EDGE).lineBetween(-8, -8, 8, 8).lineBetween(-8, 8, 8, -8);
    } else if (on) g.fillStyle(FOCUS).fillCircle(0, 0, 16);
    else g.lineStyle(2, EDGE).strokeCircle(0, 0, 15);
    numbers[i]?.setVisible(!disabled.has(i)).setColor(on ? '#141b34' : TEXT);
  }

  /** `force`: avisa del foco aunque no cambie (pasar el ratón por el objeto de la tarjeta ya enfocada). */
  function setFocus(i: number, say = true, force = false) {
    if (i !== focus || force) area.onFocus?.(i);
    if (i !== focus && say) announce(describe(i));
    focus = i;
    boxes.forEach((b, k) => {
      const on = k === i && !disabled.has(k);
      b.setStrokeStyle(on ? 5 : 2, on ? FOCUS : EDGE);
      paintBadge(k);
    });
  }

  function firstEnabled(from: number, dir: 1 | -1): number {
    for (let k = 1; k <= items.length; k++) {
      const idx = (from + dir * k + items.length * 2) % items.length;
      if (!disabled.has(idx)) return idx;
    }
    return from;
  }

  /** Sube o baja una fila; si ahí no hay opción disponible, pasa a la siguiente en orden. */
  function vertical(dir: 1 | -1): number {
    const to = focus + dir * cols;
    return to >= 0 && to < items.length && !disabled.has(to) ? to : firstEnabled(focus, dir);
  }

  function choose(i: number) {
    if (!disabled.has(i)) onChoose(i);
  }

  const onKey = (e: KeyboardEvent) => {
    // Mantener una tecla pulsada no puede elegir por ti: cada elección es una pulsación.
    if (e.repeat) return;
    if (e.key === 'ArrowRight') setFocus(firstEnabled(focus, 1));
    else if (e.key === 'ArrowLeft') setFocus(firstEnabled(focus, -1));
    else if (e.key === 'ArrowDown') setFocus(vertical(1));
    else if (e.key === 'ArrowUp') setFocus(vertical(-1));
    else if (e.key === 'Enter' || e.key === ' ') choose(focus);
    else if (/^[1-9]$/.test(e.key)) {
      const idx = Number(e.key) - 1;
      if (idx < items.length) {
        setFocus(idx);
        choose(idx);
      }
    }
  };
  scene.input.keyboard?.on('keydown', onKey);
  setFocus(0, false);

  return {
    disable(i) {
      disabled.add(i);
      texts[i]?.setText(OFF + (items[i]?.label ?? '')).setColor(MUTED);
      boxes[i]?.setFillStyle(PANEL_OFF).disableInteractive();
      setFocus(disabled.has(focus) ? firstEnabled(focus, 1) : focus, false);
    },
    describeFocus: () => describe(focus),
    focused: () => focus,
    pick: (i) => choose(i),
    focusItem: (i) => !disabled.has(i) && setFocus(i, true, true),
    art,
    enabledCount: () => items.length - disabled.size,
    destroy() {
      scene.input.keyboard?.off('keydown', onKey);
      [...boxes, ...texts, ...badges, ...numbers].forEach((o) => o.destroy());
    },
  };
}

/**
 * Acción con su tecla escrita que también se puede tocar: en un teléfono no hay Enter ni Esc.
 * Devuelve el texto para colocar el siguiente a su lado.
 */
export function actionButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onTap: () => void,
  opts: { size?: number; primary?: boolean } = {},
): Phaser.GameObjects.Text {
  const { size = 22, primary = false } = opts;
  const t = scene.add
    .text(x, y, label, style(size, primary ? '#141b34' : TEXT, undefined, 700))
    .setPadding(16, 9, 16, 9)
    .setBackgroundColor(primary ? '#ffd166' : '#222c4f')
    .setInteractive({ useHandCursor: true });
  // Se ve al presionar y actúa al soltar: si abriera un panel al presionar, el navegador terminaría el
  // clic sobre el lienzo y le quitaría el foco al panel.
  t.on('pointerdown', () => t.setAlpha(0.7));
  t.on('pointerout', () => t.setAlpha(1));
  t.on('pointerup', () => {
    t.setAlpha(1);
    onTap();
  });
  return t;
}

/** Pie de ayuda con la tecla que continúa. */
export function footer(scene: Phaser.Scene, text: string, y = 684) {
  return scene.add.text(40, y, text, style(SIZE_SMALL, MUTED));
}

/**
 * Cabecera común: dónde estás a la izquierda; a la derecha la alarma (fallos de esta pasada) y el
 * puntaje. La alarma es texto con cifras, no solo color. Devuelve `refresh` para actualizarla al
 * instante tras cada jugada.
 */
export function header(scene: Phaser.Scene, left: string): () => void {
  const title = scene.add.text(40, 16, left, style(SIZE_BODY, TEXT, undefined, 700));
  const right = scene.add.text(1240, 16, '', style(SIZE_BODY, ACCENT)).setOrigin(1, 0);
  const refresh = () => {
    const { state, level } = getSession();
    const last = state.strikes >= level.maxStrikes - 1;
    right
      .setColor(last ? BAD : ACCENT)
      .setText(
        `Alarma: ${state.strikes} de ${level.maxStrikes}   Puntaje: ${currentScore()}   Errores: ${state.errors}`,
      );
    // El título cede el espacio que ocupa el marcador: nunca se pisan, ni con nombres largos.
    fitWidth(title, 1240 - right.width - 40 - 24 - 40, left);
  };
  refresh();
  return refresh;
}

/** Entrada suave de escena; corta para no frenar el ritmo. */
export function fadeIn(scene: Phaser.Scene) {
  scene.cameras.main.fadeIn(180, 20, 27, 52);
}
