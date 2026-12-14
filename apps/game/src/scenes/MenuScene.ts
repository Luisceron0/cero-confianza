import Phaser from 'phaser';
import { LEVELS } from '@cero-confianza/core';
import { startSessionOnline } from '../session.js';
import {
  ACCENT,
  CORAL,
  INK,
  MUTED,
  setupCamera,
  SIZE_BODY,
  SIZE_SMALL,
  style,
  TEXT,
  W,
  WALL,
} from '../theme.js';
import { announce, speak } from '../announce.js';
import { Hero } from '../stage/hero.js';
import { openPanel } from '../overlay.js';
import { loadSettings, motionReduced, nextShake, saveSettings } from '../settings.js';
import { actionButton, createChoiceList, fadeIn, footer } from '../ui.js';

const TAGLINE =
  'Eres la vulnerabilidad. Recorre el sistema, cruza sus defensas rotas y después aprende a detenerte.';
const MENU_HELP = 'Flechas o números para elegir. Enter o Espacio para confirmar.';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('menu');
  }

  create() {
    setupCamera(this);
    fadeIn(this);
    const levels = Object.values(LEVELS);

    // Con más de tres casos la portada se compacta para que quepan dos filas de tarjetas.
    const compact = levels.length > 3;
    this.add.text(
      40,
      compact ? 20 : 44,
      'Cero Confianza',
      style(compact ? 60 : 76, TEXT, undefined, 800),
    );
    this.add.text(44, compact ? 98 : 144, TAGLINE, style(24, TEXT, 720));
    this.drawStreet(compact);
    this.add.text(
      44,
      compact ? 168 : 250,
      'Elige un caso',
      style(SIZE_BODY + 4, ACCENT, undefined, 700),
    );

    const items = levels.map((l) => ({ label: `${l.owaspCategory}\n${l.title}` }));
    let starting = false;
    const status = this.add
      .text(W - 40, compact ? 172 : 254, '', style(SIZE_BODY, MUTED))
      .setOrigin(1, 0);
    const heroes: Hero[] = [];
    const area = {
      x: 40,
      y: compact ? 208 : 296,
      width: W - 80,
      cols: 3,
      artHeight: compact ? 96 : 170,
      maxBottom: 636,
      onFocus: (i: number) => heroes[i]?.hop(),
    };
    const list = createChoiceList(this, items, area, (i) => {
      const level = levels[i];
      if (!level || starting) return;
      starting = true;
      status.setText('Conectando…');
      // Con API: semilla y token del servidor. Sin API o si falla: modo local, el juego sigue.
      void startSessionOnline(level.id).then(() => this.scene.start('map'));
    });
    // Cada caso muestra a su protagonista en una ventana encendida.
    list.art.forEach((p, i) => {
      const g = this.add.graphics();
      const k = area.artHeight / 170;
      g.fillStyle(INK).fillRoundedRect(p.x - 84 * k, p.y - 62 * k, 168 * k, 134 * k, 10 * k);
      g.fillStyle(WALL).fillRoundedRect(p.x - 76 * k, p.y - 54 * k, 152 * k, 118 * k, 5 * k);
      const hero = new Hero(this, p.x, p.y + 60 * k, levels[i]?.avatar ?? 'dato').setScale(
        1.15 * k,
      );
      if (!motionReduced()) heroes[i] = hero.breathe();
    });
    footer(this, MENU_HELP);
    announce(speak('Cero Confianza.', TAGLINE, 'Elige un caso.', list.describeFocus(), MENU_HELP));

    // Accesibilidad: sacudida 100/50/0 % (tecla S) y "reducir destellos" (tecla F).
    const showPrefs = () => {
      const st = loadSettings();
      shakeBtn.setText(`[S] Sacudida: ${Math.round(st.shake * 100)} %`);
      flashBtn.setText(`[F] Reducir destellos: ${st.reduceFlashes ? 'sí' : 'no'}`);
      flashBtn.setX(shakeBtn.x + shakeBtn.width + 12);
      aboutBtn.setX(flashBtn.x + flashBtn.width + 12);
    };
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
            label: 'Recorrido',
            text: 'El sitio: tu navegador → CloudFront → S3 privado. Tu puntaje: tu navegador → API Gateway → Lambda → DynamoDB. El tutor: tu navegador → API Gateway → Lambda → Bedrock con Guardrails.',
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
    const toggleShake = () => {
      const st = loadSettings();
      saveSettings({ ...st, shake: nextShake(st.shake) });
      showPrefs();
    };
    const toggleFlashes = () => {
      const st = loadSettings();
      saveSettings({ ...st, reduceFlashes: !st.reduceFlashes });
      showPrefs();
    };
    const pref = (fn: () => void) => actionButton(this, 40, 638, '', fn, { size: SIZE_SMALL });
    const shakeBtn = pref(toggleShake);
    const flashBtn = pref(toggleFlashes);
    const aboutBtn = pref(openAbout).setText('[A] Cómo está hecho');
    showPrefs();
    const onPref = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 's') toggleShake();
      else if (k === 'f') toggleFlashes();
      else if (k === 'a') openAbout();
    };
    this.input.keyboard?.on('keydown', onPref);
    this.events.once('shutdown', () => this.input.keyboard?.off('keydown', onPref));
  }

  /** Edificio en silueta: una ventana coral entre las apagadas anuncia de qué va el juego. */
  private drawStreet(compact = false) {
    const g = this.add.graphics();
    const rows = compact ? 2 : 3;
    const y0 = compact ? 20 : 40;
    const step = compact ? 54 : 62;
    g.fillStyle(0x1d2647).fillRoundedRect(850, y0, 390, compact ? 142 : 236, {
      tl: 10,
      tr: 10,
      bl: 0,
      br: 0,
    });
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < 6; c++) {
        const lit = r === 1 && c === 4;
        g.fillStyle(lit ? CORAL : (r * 5 + c * 3) % 4 === 0 ? WALL : 0x2c3862);
        g.fillRoundedRect(874 + c * 60, y0 + 22 + r * step, 42, 44, 4);
      }
    const ey = y0 + 22 + step + 22;
    g.fillStyle(0xffffff).fillCircle(1127, ey, 6).fillCircle(1143, ey, 6);
    g.fillStyle(INK).fillCircle(1128, ey, 3).fillCircle(1144, ey, 3);
  }
}
