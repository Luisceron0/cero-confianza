import Phaser from 'phaser';
import { FOCUS, PANEL, SIZE_BODY, style, TEXT, MUTED } from './theme.js';

export interface ChoiceItem {
  label: string;
}

export interface ChoiceList {
  /** Marca una opción como descartada (ícono [X] + etiqueta, no solo color). */
  disable(index: number): void;
  enabledCount(): number;
  destroy(): void;
}

/**
 * Lista de opciones con foco siempre visible: marco grueso amarillo + marcador ">" (no depende
 * del color solo). Teclado: flechas, 1-9, Enter/Espacio. También ratón. Contenido solo como texto.
 */
export function createChoiceList(
  scene: Phaser.Scene,
  items: readonly ChoiceItem[],
  area: { x: number; y: number; width: number },
  onChoose: (index: number) => void,
): ChoiceList {
  const disabled = new Set<number>();
  const boxes: Phaser.GameObjects.Rectangle[] = [];
  const texts: Phaser.GameObjects.Text[] = [];
  const pad = 12;
  let y = area.y;
  items.forEach((item, i) => {
    const text = scene.add.text(
      area.x + pad + 34,
      y + pad,
      `${i + 1}. ${item.label}`,
      style(SIZE_BODY, TEXT, area.width - 2 * pad - 34),
    );
    const h = text.height + 2 * pad;
    const box = scene.add
      .rectangle(area.x, y, area.width, h, PANEL)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0x56607f)
      .setInteractive({ useHandCursor: true });
    box.on('pointerover', () => !disabled.has(i) && setFocus(i));
    box.on('pointerdown', () => choose(i));
    scene.children.bringToTop(text);
    boxes.push(box);
    texts.push(text);
    y += h + 10;
  });

  const marker = scene.add.text(area.x + pad, area.y + pad, '>', style(SIZE_BODY, '#ffd166'));
  let focus = 0;

  function setFocus(i: number) {
    focus = i;
    boxes.forEach((b, k) => {
      b.setStrokeStyle(k === i ? 5 : 2, k === i ? FOCUS : 0x56607f);
    });
    marker.setPosition(area.x + pad, (boxes[i]?.y ?? 0) + pad).setVisible(!disabled.has(i));
  }

  function firstEnabled(from: number, dir: 1 | -1): number {
    for (let k = 1; k <= items.length; k++) {
      const idx = (from + dir * k + items.length * 2) % items.length;
      if (!disabled.has(idx)) return idx;
    }
    return from;
  }

  function choose(i: number) {
    if (!disabled.has(i)) onChoose(i);
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') setFocus(firstEnabled(focus, 1));
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') setFocus(firstEnabled(focus, -1));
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
  setFocus(0);

  return {
    disable(i) {
      disabled.add(i);
      texts[i]?.setText(`[X] DESCARTADA — ${items[i]?.label ?? ''}`).setColor(MUTED);
      boxes[i]?.setFillStyle(0x181b27).disableInteractive();
      if (disabled.has(focus)) setFocus(firstEnabled(focus, 1));
    },
    enabledCount: () => items.length - disabled.size,
    destroy() {
      scene.input.keyboard?.off('keydown', onKey);
      [...boxes, ...texts, marker].forEach((o) => o.destroy());
    },
  };
}

/** Pie de ayuda con la tecla que continúa. */
export function footer(scene: Phaser.Scene, text: string, y = 676) {
  return scene.add.text(40, y, text, style(18, MUTED));
}
