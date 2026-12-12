import Phaser from 'phaser';
import { getSession, startSession } from '../session.js';
import { ACCENT, BG, GOOD, MUTED, SIZE_BODY, SIZE_TITLE, style, W } from '../theme.js';
import { scoreOf } from '@cero-confianza/core';

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('result');
  }

  create() {
    this.cameras.main.setBackgroundColor(BG);
    const s = getSession();
    this.add.text(W / 2, 90, 'Sistema asegurado', style(SIZE_TITLE + 8, GOOD)).setOrigin(0.5);
    this.add
      .text(W / 2, 190, `Puntaje: ${scoreOf(s.state)}`, style(SIZE_TITLE, ACCENT))
      .setOrigin(0.5);
    this.add
      .text(
        W / 2,
        260,
        `Aciertos puntuados: ${s.state.scored}   Errores: ${s.state.errors}   Turnos: ${s.state.turns}`,
        style(SIZE_BODY, MUTED),
      )
      .setOrigin(0.5);
    this.add
      .text(W / 2, 360, s.level.closing, style(SIZE_BODY + 2, '#f2f2f2', 900))
      .setOrigin(0.5, 0);
    this.add
      .text(W / 2, 600, '[ Enter ]  Jugar de nuevo', style(SIZE_TITLE - 8, ACCENT))
      .setOrigin(0.5);

    const again = () => {
      startSession(s.level.id);
      this.scene.start('map');
    };
    this.time.delayedCall(150, () => {
      const onKey = (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && again();
      this.input.keyboard?.on('keydown', onKey);
      this.events.once('shutdown', () => this.input.keyboard?.off('keydown', onKey));
    });
  }
}
