import Phaser from 'phaser';
import { leaderboard, submitScore } from '../api.js';
import { feedback } from '../feedback.js';
import { openRanking } from '../overlay.js';
import { getSession, startSessionOnline } from '../session.js';
import { ACCENT, BG, GOOD, MUTED, SIZE_BODY, SIZE_TITLE, style, W } from '../theme.js';
import { scoreOf } from '@cero-confianza/core';

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('result');
  }

  create() {
    this.cameras.main.setBackgroundColor(BG);
    const s = getSession();
    feedback(this, 'large', W / 2, 120); // la partida terminó: momento de mayor impacto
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

    let busy = false;
    const again = () => {
      if (busy) return;
      busy = true;
      void startSessionOnline(s.level.id).then(() => this.scene.start('map'));
    };
    const token = s.token;
    const showRanking = () => {
      if (!token || busy) return;
      busy = true;
      openRanking({
        title: 'Ranking',
        summary: `Tu partida: ${scoreOf(s.state)} puntos. El servidor vuelve a jugar tus jugadas y guarda su propio cálculo.`,
        submit: (alias) => submitScore(token, alias, s.moves),
        fetchTop: () => leaderboard(s.level.id),
        onClose: () => {
          busy = false;
        },
      });
    };
    if (token) {
      this.add
        .text(W / 2, 520, '[ R ]  Enviar al ranking', style(SIZE_BODY + 4, ACCENT))
        .setOrigin(0.5);
    }
    this.time.delayedCall(150, () => {
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') again();
        else if (e.key === 'r' || e.key === 'R') showRanking();
      };
      this.input.keyboard?.on('keydown', onKey);
      this.events.once('shutdown', () => this.input.keyboard?.off('keydown', onKey));
    });
  }
}
