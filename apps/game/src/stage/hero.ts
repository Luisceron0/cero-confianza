// La vulnerabilidad como personaje. Una sola figura coral con tres cuerpos: dato, petición y paquete.
import Phaser from 'phaser';
import type { Avatar } from '@cero-confianza/core';
import { CORAL, INK, INK_TEXT, WHITE, style } from '../theme.js';

const SHADE = 0xa82415;

function drawBody(g: Phaser.GameObjects.Graphics, avatar: Avatar) {
  g.fillStyle(CORAL);
  if (avatar === 'dato') {
    // Gota: círculos cada vez menores hacia arriba, con la punta ladeada.
    g.fillCircle(0, -29, 30);
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      g.fillCircle(-8 * t * t, -38 - 44 * t, 26 * (1 - t) ** 0.85 + 2);
    }
  } else if (avatar === 'peticion') {
    g.fillRoundedRect(-38, -56, 76, 54, 8);
    g.lineStyle(4, SHADE).beginPath();
    g.moveTo(-34, -52).lineTo(0, -38).lineTo(34, -52).strokePath();
  } else {
    g.fillRoundedRect(-31, -60, 62, 58, 5);
    g.fillStyle(SHADE).fillRect(-31, -60, 62, 11);
    g.fillStyle(0xffb3a8).fillRect(-6, -60, 12, 11);
  }
  // pies
  g.fillStyle(SHADE).fillEllipse(-13, 0, 18, 9).fillEllipse(13, 0, 18, 9);
}

export class Hero extends Phaser.GameObjects.Container {
  /** Figura interior: respira sin interferir con las animaciones del contenedor. */
  readonly figure: Phaser.GameObjects.Container;
  private readonly eyes: Phaser.GameObjects.Graphics;
  private readonly mask2: Phaser.GameObjects.Graphics;
  private readonly tag: Phaser.GameObjects.Container;
  private readonly tagText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number, avatar: Avatar) {
    super(scene, x, y);
    const body = scene.add.graphics();
    drawBody(body, avatar);
    this.eyes = scene.add.graphics();
    this.mask2 = scene.add.graphics().setVisible(false);
    // Disfraz: sombrero y bigote. Se entiende sin leer.
    this.mask2
      .fillStyle(INK)
      .fillRoundedRect(-32, -70, 64, 9, 4)
      .fillRoundedRect(-20, -94, 40, 28, 6)
      .fillEllipse(-9, -19, 22, 10)
      .fillEllipse(13, -19, 22, 10);
    const card = scene.add.graphics();
    card.fillStyle(WHITE).fillRoundedRect(-25, -15, 50, 30, 5);
    card.lineStyle(3, INK).strokeRoundedRect(-25, -15, 50, 30, 5);
    this.tagText = scene.add.text(0, 0, '', style(20, INK_TEXT, undefined, 700)).setOrigin(0.5);
    this.tag = scene.add.container(0, -96, [card, this.tagText]).setVisible(false);
    this.figure = scene.add.container(0, 0, [body, this.eyes, this.mask2, this.tag]);
    this.add(this.figure);
    this.look('normal');
    scene.add.existing(this);
  }

  look(mood: 'normal' | 'dizzy' | 'happy'): this {
    const g = this.eyes.clear();
    for (const x of [-5, 15]) {
      if (mood === 'normal') {
        g.fillStyle(WHITE).fillCircle(x, -34, 8);
        g.fillStyle(INK).fillCircle(x + 2, -34, 4);
      } else if (mood === 'dizzy') {
        g.lineStyle(4, WHITE);
        g.lineBetween(x - 6, -40, x + 6, -28).lineBetween(x - 6, -28, x + 6, -40);
      } else {
        g.lineStyle(4, WHITE).beginPath();
        g.arc(x, -31, 7, Math.PI, Math.PI * 2).strokePath();
      }
    }
    return this;
  }

  disguise(on: boolean): this {
    this.mask2.setVisible(on);
    return this;
  }

  label(text: string | null): this {
    this.tag.setVisible(text !== null);
    if (text !== null) this.tagText.setText(text);
    return this;
  }

  /** Devuelve la figura a su estado neutro (tras cancelar cualquier animación). */
  neutral(): this {
    this.setScale(1).setAngle(0).setAlpha(1);
    return this.look('normal').disguise(false).label(null);
  }

  breathe(): this {
    this.scene.tweens.add({
      targets: this.figure,
      scaleY: 1.05,
      scaleX: 0.97,
      duration: 620,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    // Parpadeo, a ritmo propio para que varios personajes no lo hagan a la vez.
    this.scene.tweens.add({
      targets: this.eyes,
      scaleY: 0.1,
      y: -31,
      duration: 70,
      yoyo: true,
      repeat: -1,
      delay: 900 + (this.x % 700),
      repeatDelay: 2600 + (this.x % 900),
    });
    return this;
  }

  /** Salto corto al recibir el foco. */
  hop(): void {
    if (this.scene.tweens.isTweening(this)) return;
    this.scene.tweens.add({
      targets: this,
      y: this.y - 14,
      duration: 130,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }
}
