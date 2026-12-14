import Phaser from 'phaser';
import { announce, speak } from '../announce.js';
import { feedback } from '../feedback.js';
import { getSession, startSessionOnline } from '../session.js';
import { Hero } from '../stage/hero.js';
import { ACCENT, BAD, GOOD, MUTED, setupCamera, SIZE_BODY, style, TEXT } from '../theme.js';
import { actionButton, fadeIn } from '../ui.js';

/** Pantalla de derrota: salta la alarma. No puntúa ni entra al ranking; enseña lo que faltó. */
export class LostScene extends Phaser.Scene {
  constructor() {
    super('lost');
  }

  create() {
    setupCamera(this);
    fadeIn(this);
    const s = getSession();
    const { state, level } = s;
    const attack = state.lostIn !== 'defense';
    const node = level.nodes.find((n) => n.id === state.nodeId);
    const enc = level.encounters.find((e) => e.id === node?.encounterId);
    const fix = level.fixes.find((f) => f.id === node?.fixId);

    const title = attack ? 'Las defensas te detectaron' : 'El sistema sigue vulnerable';
    const summary = attack
      ? `Fallaste ${level.maxStrikes} veces en la pasada de ataque y saltó la alarma.`
      : `Elegiste ${level.maxStrikes} arreglos que no corrigen la causa raíz, y la vulnerabilidad volvió a pasar.`;
    const lesson: { label: string; text: string }[] = [];
    if (attack && enc) {
      const right = enc.cards.find((c) => c.effect.kind === 'breach');
      lesson.push({ label: 'Lo que fallaba en la defensa', text: enc.weakness });
      if (right) lesson.push({ label: 'Lo que sí funcionaba', text: right.label });
    } else if (fix) {
      const right = fix.options.find((o) => o.correct);
      if (right) {
        lesson.push({ label: 'El arreglo correcto era', text: right.label });
        lesson.push({ label: 'Por qué', text: right.explanation });
      }
    }

    // Por encima de la explicación (empieza en y = 270), que ocupa todo el ancho.
    new Hero(this, 1060, 250, level.avatar)
      .look(attack ? 'dizzy' : 'happy')
      .setScale(2)
      .setAngle(attack ? -14 : 0);
    feedback(this, 'medium', 1060, 200);

    this.add.text(40, 36, title, style(48, attack ? BAD : GOOD, 880, 800));
    this.add.text(40, 130, summary, style(SIZE_BODY + 4, TEXT, 880));
    this.add.text(40, 206, 'Esta partida no puntúa ni entra al ranking.', style(SIZE_BODY, MUTED));
    let y = 270;
    for (const l of lesson) {
      const head = this.add.text(40, y, l.label, style(SIZE_BODY, ACCENT, 1160, 700));
      const body = this.add.text(40, y + head.height + 4, l.text, style(SIZE_BODY + 2, TEXT, 1160));
      y += head.height + body.height + 22;
    }
    announce(
      speak(
        title,
        summary,
        'Esta partida no puntúa ni entra al ranking.',
        ...lesson.map((l) => `${l.label}: ${l.text}`),
        'Enter: intentarlo de nuevo. Esc: volver a los casos.',
      ),
    );

    let busy = false;
    const again = () => {
      if (busy) return;
      busy = true;
      void startSessionOnline(level.id).then(() => this.scene.start('map'));
    };
    const toMenu = () => {
      if (!busy) this.scene.start('menu');
    };
    const retry = actionButton(this, 40, 610, 'Enter: intentarlo de nuevo', again, {
      size: 26,
      primary: true,
    });
    actionButton(this, 40 + retry.width + 16, 610, 'Esc: volver a los casos', toMenu, { size: 26 });
    this.time.delayedCall(250, () => {
      const onKey = (e: KeyboardEvent) => {
        if (e.repeat || busy) return;
        if (e.key === 'Enter' || e.key === ' ') again();
        else if (e.key === 'Escape') toMenu();
      };
      this.input.keyboard?.on('keydown', onKey);
      this.events.once('shutdown', () => this.input.keyboard?.off('keydown', onKey));
    });
  }
}
