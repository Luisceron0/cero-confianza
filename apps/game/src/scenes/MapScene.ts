import Phaser from 'phaser';
import { currentScore, getSession, nodeStatuses, pathOf, type NodeStatus } from '../session.js';
import {
  ACCENT,
  BAD,
  BG,
  FOCUS,
  EDGE,
  GOOD,
  MUTED,
  PANEL,
  SIZE_BODY,
  SIZE_SMALL,
  style,
  TEXT,
  W,
} from '../theme.js';
import { footer } from '../ui.js';

const LABEL: Record<NodeStatus, string> = {
  active: '( ) ACTIVA',
  current: '>> AQUÍ',
  broken: '(!) ROTA',
  fixed: '(ok) ARREGLADA',
};
const COLOR: Record<NodeStatus, string> = {
  active: TEXT,
  current: ACCENT,
  broken: BAD,
  fixed: GOOD,
};

export class MapScene extends Phaser.Scene {
  constructor() {
    super('map');
  }

  create() {
    this.cameras.main.setBackgroundColor(BG);
    const s = getSession();
    const path = pathOf(s.level);
    const statuses = nodeStatuses(s);

    const phaseText =
      s.state.phase === 'attack'
        ? 'PASADA DE ATAQUE: las defensas están rotas, ábrete camino.'
        : 'PASADA DE DEFENSA: el sistema está en revisión. Elige el arreglo correcto.';
    this.add.text(40, 28, s.level.owaspCategory, style(SIZE_BODY, MUTED));
    this.add.text(40, 62, phaseText, style(SIZE_BODY + 2, ACCENT, W - 80));
    this.add
      .text(W - 40, 28, `Puntaje: ${currentScore()}   Errores: ${s.state.errors}`, style(SIZE_BODY))
      .setOrigin(1, 0);

    const boxW = 170;
    const gap = 30;
    const total = path.length * boxW + (path.length - 1) * gap;
    const x0 = (W - total) / 2;
    const y = 280;
    path.forEach((id, i) => {
      const node = s.level.nodes.find((n) => n.id === id);
      const st = statuses.get(id) ?? 'active';
      const x = x0 + i * (boxW + gap);
      const box = this.add.rectangle(x, y, boxW, 150, PANEL).setOrigin(0, 0);
      box.setStrokeStyle(st === 'current' ? 6 : 2, st === 'current' ? FOCUS : EDGE);
      this.add.text(x + 10, y + 12, node?.name ?? id, style(SIZE_SMALL, TEXT, boxW - 20));
      this.add.text(x + 10, y + 100, LABEL[st], style(SIZE_SMALL, COLOR[st], boxW - 20));
      if (i < path.length - 1) this.add.text(x + boxW + 4, y + 62, '→', style(SIZE_BODY, MUTED));
      if (st === 'current') {
        this.add.text(x + boxW / 2, y - 46, 'TÚ ▼', style(SIZE_BODY + 4, ACCENT)).setOrigin(0.5);
      }
    });

    this.add
      .text(W / 2, 520, '[ Enter ]  Entrar al nodo', style(SIZE_BODY + 8, ACCENT))
      .setOrigin(0.5);
    footer(this, 'Enter o Espacio para continuar.');

    const go = () => this.scene.start('encounter');
    const onKey = (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && go();
    this.input.keyboard?.on('keydown', onKey);
    this.events.once('shutdown', () => this.input.keyboard?.off('keydown', onKey));
  }
}
