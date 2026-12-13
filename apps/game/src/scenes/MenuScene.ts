import Phaser from 'phaser';
import { LEVELS } from '@cero-confianza/core';
import { startSessionOnline } from '../session.js';
import { ACCENT, BG, MUTED, SIZE_BODY, SIZE_TITLE, style, TEXT, W } from '../theme.js';
import { openPanel } from '../overlay.js';
import { loadSettings, nextShake, saveSettings } from '../settings.js';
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
      label: `${l.owaspCategory}: ${l.title}${l.fixes.length === 0 ? ' (solo pasada de ataque)' : ''}`,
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

    // Accesibilidad: sacudida 100/50/0 % (tecla S) y "reducir destellos" (tecla F).
    const prefs = this.add.text(W / 2, 640, '', style(SIZE_BODY, MUTED)).setOrigin(0.5);
    const showPrefs = () => {
      const st = loadSettings();
      prefs.setText(
        `[S] Sacudida: ${Math.round(st.shake * 100)} %    [F] Reducir destellos: ${st.reduceFlashes ? 'sí' : 'no'}    [A] Cómo está hecho`,
      );
    };
    showPrefs();
    // RF-008: arquitectura propia y cómo aplica lo que enseña (texto; sin datos de la red).
    const openAbout = () =>
      openPanel({
        title: 'Cómo está hecho este juego',
        lines: [
          {
            label: 'Arquitectura',
            text: 'Juegas en el navegador. El sitio se entrega desde CloudFront, que lee un bucket de S3 privado. Cuando envías tu puntaje, la petición pasa por API Gateway, una función Lambda y una tabla DynamoDB. El tutor usa otra Lambda con Amazon Bedrock (Nova Lite) y Guardrails. Las voces se generaron antes con Amazon Polly.',
          },
          {
            label: 'Valida en el servidor',
            text: 'Tu puntaje no se acepta tal cual. El servidor vuelve a jugar tus movimientos con el mismo motor del juego y calcula su propio resultado, así que el navegador nunca decide.',
          },
          {
            label: 'Mínimo privilegio',
            text: 'Cada función Lambda solo puede tocar lo que necesita: su tabla y su clave. La del tutor, además, solo puede usar un modelo y un guardrail.',
          },
          {
            label: 'Cadena de suministro',
            text: 'Las dependencias quedan fijadas en un lockfile, se instalan sin ejecutar scripts, se auditan y se escanean en busca de secretos en cada cambio.',
          },
          {
            label: 'Navegador',
            text: 'Una política de seguridad estricta (CSP) limita lo que la página puede cargar y a dónde puede conectarse. Los alias y las respuestas del tutor se muestran siempre como texto, nunca como HTML.',
          },
        ],
        source: { label: 'OWASP Top 10:2025', url: 'https://owasp.org/Top10/2025/' },
        closeLabel: 'Volver',
        onClose: () => undefined,
      });
    const onPref = (e: KeyboardEvent) => {
      const st = loadSettings();
      if (e.key === 's' || e.key === 'S') saveSettings({ ...st, shake: nextShake(st.shake) });
      else if (e.key === 'f' || e.key === 'F')
        saveSettings({ ...st, reduceFlashes: !st.reduceFlashes });
      else if (e.key === 'a' || e.key === 'A') {
        openAbout();
        return;
      } else return;
      showPrefs();
    };
    this.input.keyboard?.on('keydown', onPref);
    this.events.once('shutdown', () => this.input.keyboard?.off('keydown', onPref));
  }
}
