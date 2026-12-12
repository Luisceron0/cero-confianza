import Phaser from 'phaser';
import { LEVELS } from '@cero-confianza/core';
import { startSession } from '../session.js';
import { ACCENT, BG, MUTED, SIZE_BODY, SIZE_TITLE, style, W } from '../theme.js';
import { footer } from '../ui.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('menu');
  }

  create() {
    this.cameras.main.setBackgroundColor(BG);
    const level = LEVELS['a05'];
    if (!level) throw new Error('falta el nivel a05');

    this.add.text(W / 2, 110, 'CERO CONFIANZA', style(SIZE_TITLE + 16, ACCENT)).setOrigin(0.5);
    this.add
      .text(
        W / 2,
        190,
        'Eres la vulnerabilidad. Las defensas son tus enemigos.',
        style(SIZE_BODY, MUTED),
      )
      .setOrigin(0.5);
    this.add
      .text(W / 2, 300, `Nivel: ${level.owaspCategory}`, style(SIZE_BODY + 4, ACCENT))
      .setOrigin(0.5);
    this.add.text(W / 2, 346, level.title, style(SIZE_TITLE - 8)).setOrigin(0.5);
    this.add
      .text(W / 2, 430, `Tú eres: ${level.playerIs}`, style(SIZE_BODY, MUTED, 900))
      .setOrigin(0.5, 0);
    this.add.text(W / 2, 560, '[ Enter ]  Comenzar', style(SIZE_TITLE - 8, ACCENT)).setOrigin(0.5);
    footer(this, 'Teclado: flechas o números para elegir, Enter o Espacio para confirmar.');

    const start = () => {
      startSession(level.id);
      this.scene.start('map');
    };
    const onKey = (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && start();
    this.input.keyboard?.on('keydown', onKey);
    this.input.once('pointerdown', start);
    this.events.once('shutdown', () => this.input.keyboard?.off('keydown', onKey));
  }
}
