import Phaser from 'phaser';
import { LEVELS } from '@cero-confianza/core';
import { startSessionOnline } from '../session.js';
import { ACCENT, BG, MUTED, SIZE_BODY, SIZE_TITLE, style, TEXT, W } from '../theme.js';
import { createChoiceList, footer } from '../ui.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('menu');
  }

  create() {
    this.cameras.main.setBackgroundColor(BG);
    const levels = Object.values(LEVELS);

    this.add.text(W / 2, 90, 'CERO CONFIANZA', style(SIZE_TITLE + 16, ACCENT)).setOrigin(0.5);
    this.add
      .text(
        W / 2,
        160,
        'Eres la vulnerabilidad. Las defensas son tus enemigos.',
        style(SIZE_BODY, MUTED),
      )
      .setOrigin(0.5);
    this.add
      .text(W / 2, 220, 'Elige un nivel (OWASP Top 10:2025)', style(SIZE_BODY + 2, TEXT))
      .setOrigin(0.5);

    const items = levels.map((l) => ({
      label: `${l.owaspCategory} — ${l.title}${l.fixes.length === 0 ? ' (solo pasada de ataque)' : ''}`,
    }));
    let starting = false;
    const status = this.add.text(W / 2, 600, '', style(SIZE_BODY, MUTED)).setOrigin(0.5);
    createChoiceList(this, items, { x: 120, y: 270, width: W - 240 }, (i) => {
      const level = levels[i];
      if (!level || starting) return;
      starting = true;
      status.setText('Conectando…');
      // Con API: semilla y token del servidor. Sin API o si falla: modo local, el juego sigue.
      void startSessionOnline(level.id).then(() => this.scene.start('map'));
    });
    footer(this, 'Flechas o números para elegir · Enter o Espacio para confirmar.');
  }
}
