import Phaser from 'phaser';
import { leaderboard, submitScore } from '../api.js';
import { announce, speak } from '../announce.js';
import { feedback } from '../feedback.js';
import { openRanking } from '../overlay.js';
import { getSession, startSessionOnline } from '../session.js';
import {
  ACCENT,
  FLOOR_DARK,
  FLOOR_FIXED,
  GOOD,
  INK,
  setupCamera,
  SIZE_BODY,
  style,
  TEXT,
  W,
  WALL_FIXED,
} from '../theme.js';
import { Hero } from '../stage/hero.js';
import { makeProp, makeVault } from '../stage/props.js';
import { actionButton, fadeIn } from '../ui.js';
import { scoreOf } from '@cero-confianza/core';

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('result');
  }

  create() {
    setupCamera(this);
    fadeIn(this);
    const s = getSession();

    // La vulnerabilidad queda fuera y el dato, a salvo detrás del último arreglo.
    const last = s.level.nodes.filter((n) => n.fixId).at(-1);
    const enc = s.level.encounters.find((e) => e.id === last?.encounterId);
    const floorY = 330;
    const g = this.add.graphics();
    g.fillStyle(INK).fillRoundedRect(632, 32, 616, 336, 14);
    g.fillStyle(WALL_FIXED).fillRoundedRect(640, 40, 600, 320, 8);
    g.fillStyle(FLOOR_FIXED).fillRect(640, floorY - 6, 600, 36);
    // Calle: la vulnerabilidad terminó fuera del edificio.
    g.fillStyle(FLOOR_DARK).fillRoundedRect(420, floorY - 2, 212, 10, 4);
    if (enc) makeProp(this, enc.stage, 860, floorY);
    makeVault(this, 1120, floorY);
    const hero = new Hero(this, 560, floorY, s.level.avatar).look('dizzy').setAngle(-14);
    hero.setDepth(1);
    feedback(this, 'large', 640, floorY - 60); // la partida terminó: momento de mayor impacto

    this.add.text(40, 36, 'Sistema asegurado', style(52, GOOD, 480, 800));
    this.add.text(40, 170, `${scoreOf(s.state)} puntos`, style(44, ACCENT, undefined, 800));
    this.add.text(
      40,
      236,
      `Aciertos puntuados: ${s.state.scored}\nErrores: ${s.state.errors}\nTurnos: ${s.state.turns}`,
      style(SIZE_BODY, TEXT),
    );
    this.add.text(40, 424, s.level.closing, style(32, TEXT, W - 80, 500));
    announce(
      speak(
        'Sistema asegurado.',
        `${scoreOf(s.state)} puntos.`,
        `Aciertos puntuados: ${s.state.scored}. Errores: ${s.state.errors}. Turnos: ${s.state.turns}.`,
        s.level.closing,
        'Enter: jugar de nuevo. Esc: volver a los casos.',
      ),
    );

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
    const toMenu = () => {
      if (!busy) this.scene.start('menu');
    };
    let x = 40;
    const button = (label: string, fn: () => void, primary = false) => {
      x += actionButton(this, x, 610, label, fn, { size: 26, primary }).width + 16;
    };
    button('Enter: jugar de nuevo', again, true);
    if (token) button('R: enviar al ranking', showRanking);
    button('Esc: volver a los casos', toMenu);
    this.time.delayedCall(150, () => {
      const onKey = (e: KeyboardEvent) => {
        if (e.repeat) return;
        if (e.key === 'Enter' || e.key === ' ') again();
        else if (e.key === 'r' || e.key === 'R') showRanking();
        else if (e.key === 'Escape') toMenu();
      };
      this.input.keyboard?.on('keydown', onKey);
      this.events.once('shutdown', () => this.input.keyboard?.off('keydown', onKey));
    });
  }
}
