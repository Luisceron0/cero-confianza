// Escenario de un encuentro: una habitación con su defensa y la vulnerabilidad que intenta cruzarla.
import Phaser from 'phaser';
import type { Avatar, StageId } from '@cero-confianza/core';
import { motionReduced } from '../settings.js';
import {
  CORAL,
  FLOOR,
  FLOOR_FIXED,
  FOCUS,
  fitWidth,
  INK,
  INK_TEXT,
  SIZE_BODY,
  SIZE_SMALL,
  STEEL,
  style,
  TEAL,
  WALL,
  WALL_FIXED,
} from '../theme.js';
import {
  choreography,
  endX,
  HOME_X,
  PROP_X,
  type Act,
  type Cue,
  type Step,
} from './choreography.js';
import { Hero } from './hero.js';
import { drawLock, makeProp, type Prop } from './props.js';
import { spotRect } from './spots.js';

export const ROOM = { x: 40, y: 62, w: 1200, h: 322 };
export const FLOOR_Y = ROOM.y + ROOM.h - 44;
const DOOR_X = 1130;

export interface StageOptions {
  stage: StageId;
  avatar: Avatar;
  defenseName: string;
  nextName: string;
}

export class StageView {
  readonly hero: Hero;
  private readonly prop: Prop;
  private readonly lock: Phaser.GameObjects.Graphics;
  private readonly room: Phaser.GameObjects.Graphics;
  private readonly door: Phaser.GameObjects.Graphics;
  private readonly trail: Phaser.GameObjects.Graphics;
  private readonly shield: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private lastDot = { x: HOME_X, y: 0 };
  private run: { steps: Step[]; act: Act; done: () => void } | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly opts: StageOptions,
  ) {
    this.room = scene.add.graphics();
    this.paintRoom(false);
    this.door = scene.add.graphics();
    this.paintDoor(false);
    fitWidth(
      scene.add
        .text(
          ROOM.x + ROOM.w - 20,
          ROOM.y + 25,
          `Sigue: ${opts.nextName}`,
          style(SIZE_SMALL, INK_TEXT),
        )
        .setOrigin(1, 0),
      300,
    );
    const sign = scene.add
      .text(PROP_X + 22, ROOM.y + 36, opts.defenseName, style(SIZE_BODY, INK_TEXT, undefined, 700))
      .setOrigin(0.5);
    // Entre el candado y el "Sigue:" de la derecha caben unos 440 px.
    fitWidth(sign, 440);
    this.lock = scene.add.graphics().setPosition(PROP_X + 22 - sign.width / 2 - 34, ROOM.y + 38);
    drawLock(this.lock, false, INK);
    this.trail = scene.add.graphics();
    this.prop = makeProp(scene, opts.stage, PROP_X, FLOOR_Y, true);
    this.shield = scene.add.graphics().setPosition(PROP_X, FLOOR_Y).setVisible(false);
    this.shield
      .fillStyle(TEAL, 0.22)
      .fillRoundedRect(-142, -208, 284, 208, 18)
      .lineStyle(7, TEAL)
      .strokeRoundedRect(-142, -208, 284, 208, 18);
    this.glow = scene.add.graphics();
    this.hero = new Hero(scene, HOME_X, FLOOR_Y, opts.avatar);
    if (!motionReduced()) this.hero.breathe();
  }

  /** Rectángulo absoluto de una zona clicable del escenario. */
  spotBounds(spot: string): { x: number; y: number; w: number; h: number } | undefined {
    const r = spotRect(this.opts.stage, spot);
    return r && { x: PROP_X + r.x, y: FLOOR_Y + r.y, w: r.w, h: r.h };
  }

  /** Resalta las zonas de la carta con el foco (marco más etiqueta de forma, no solo color). */
  highlight(spots: readonly string[]): void {
    this.glow.clear();
    for (const id of spots) {
      const b = this.spotBounds(id);
      if (!b) continue;
      this.glow.fillStyle(FOCUS, 0.16).fillRoundedRect(b.x, b.y, b.w, b.h, 10);
      this.glow.lineStyle(5, FOCUS).strokeRoundedRect(b.x, b.y, b.w, b.h, 10);
    }
  }

  /** Marca en coral las zonas de una jugada fallida: la defensa las detectó. Se apaga sola. */
  mark(spots: readonly string[]): void {
    this.glow.clear();
    for (const id of spots) {
      const b = this.spotBounds(id);
      if (!b) continue;
      this.glow.fillStyle(CORAL, 0.25).fillRoundedRect(b.x, b.y, b.w, b.h, 10);
      this.glow.lineStyle(5, CORAL).strokeRoundedRect(b.x, b.y, b.w, b.h, 10);
      // X además del color: no depende solo del tono.
      this.glow
        .lineStyle(5, CORAL)
        .lineBetween(b.x + 10, b.y + 10, b.x + b.w - 10, b.y + b.h - 10)
        .lineBetween(b.x + b.w - 10, b.y + 10, b.x + 10, b.y + b.h - 10);
    }
    this.scene.time.delayedCall(1100, () => this.glow.active && this.glow.clear());
  }

  get busy(): boolean {
    return this.run !== null;
  }

  /** Representa una jugada. Si ya había otra en curso, la termina antes. */
  perform(act: Act, done: () => void = () => undefined): void {
    this.finish();
    this.reset();
    const run = { steps: choreography(act, this.opts.stage), act, done };
    this.run = run;
    if (motionReduced()) this.finish();
    else this.next(run, 0);
  }

  /** Salta al resultado de la jugada en curso (Enter, clic u otra elección). */
  finish(completed = false): void {
    const run = this.run;
    if (!run) return;
    this.run = null;
    if (!completed) this.drawWholeTrail(run.steps);
    const { tweens } = this.scene;
    [this.hero, this.prop.gate, this.prop.root, this.lock].forEach((t) => tweens.killTweensOf(t));
    this.hero.neutral().setPosition(endX(run.steps), FLOOR_Y);
    this.prop.root.setX(PROP_X);
    this.lock.setAngle(0);
    const passed = run.steps.some((s) => s.cue === 'open') && run.act !== 'slip';
    if (passed) {
      this.hero.look('happy');
      this.setGate(this.prop.open);
      drawLock(this.lock, true, CORAL);
      this.paintDoor(true);
    } else if (run.act === 'crash') {
      this.hero.look('dizzy');
      this.raiseShield();
    } else {
      this.reset();
    }
    run.done();
  }

  private reset() {
    this.hero.neutral().setPosition(HOME_X, FLOOR_Y);
    this.setGate(this.prop.closed);
    this.prop.gate.setAlpha(1).setScale(1);
    drawLock(this.lock, false, INK);
    this.paintDoor(false);
    this.trail.clear();
    this.lastDot = { x: HOME_X, y: 0 };
  }

  private setGate(p: { x: number; y: number; angle: number; scaleY: number }) {
    this.prop.gate.setPosition(p.x, p.y).setAngle(p.angle).setScale(1, p.scaleY);
  }

  private next(run: NonNullable<StageView['run']>, i: number): void {
    if (this.run !== run) return;
    const step = run.steps[i];
    if (!step) {
      this.finish(true);
      return;
    }
    if (step.cue) this.cue(step.cue);
    const { y, ...rest } = step.to ?? {};
    this.scene.tweens.add({
      targets: this.hero,
      ...rest,
      ...(y === undefined ? {} : { y: FLOOR_Y + y }),
      // Un paso sin destino es una pausa: se anima una propiedad inerte para respetar el hit-stop.
      ...(step.to ? {} : { depth: this.hero.depth }),
      duration: step.ms,
      ease: step.ease ?? 'Linear',
      onUpdate: () => this.dropTrail(),
      onComplete: () => this.next(run, i + 1),
    });
  }

  /** Sin animación (saltada o movimiento reducido) el recorrido se dibuja completo: es información. */
  private drawWholeTrail(steps: readonly Step[]) {
    this.trail.clear().fillStyle(CORAL, 0.85);
    let from = { x: HOME_X, y: 0 };
    let hidden = false;
    for (const { to } of steps) {
      const next = { x: to?.x ?? from.x, y: to?.y ?? from.y };
      hidden = (to?.alpha ?? (hidden ? 0 : 1)) < 1;
      const dots = Math.floor(Math.hypot(next.x - from.x, next.y - from.y) / 26);
      for (let i = 1; i <= dots && !hidden; i++) {
        const t = i / dots;
        this.trail.fillCircle(
          from.x + (next.x - from.x) * t,
          FLOOR_Y + from.y + (next.y - from.y) * t - 16,
          5,
        );
      }
      from = next;
    }
  }

  /** Huella coral: deja dibujado el camino que siguió la vulnerabilidad. */
  private dropTrail() {
    const x = this.hero.x;
    const y = this.hero.y - FLOOR_Y;
    if (this.hero.alpha < 1 || Math.hypot(x - this.lastDot.x, y - this.lastDot.y) < 24) return;
    this.lastDot = { x, y };
    this.trail.fillStyle(CORAL, 0.85).fillCircle(x, FLOOR_Y + y - 16, 5);
  }

  private cue(c: Cue) {
    const { tweens } = this.scene;
    switch (c) {
      case 'open':
        drawLock(this.lock, true, CORAL);
        this.paintDoor(true);
        tweens.add({
          targets: this.prop.gate,
          ...this.prop.open,
          duration: 260,
          ease: 'Back.easeOut',
        });
        break;
      case 'grab':
        tweens.add({
          targets: this.prop.gate,
          x: this.hero.x - PROP_X,
          y: this.prop.gate.y + 60,
          scale: 0.5,
          alpha: 0,
          duration: 320,
          ease: 'Quad.easeIn',
        });
        break;
      case 'bump':
        tweens.add({
          targets: this.prop.root,
          x: PROP_X + 10,
          duration: 60,
          yoyo: true,
          repeat: 1,
        });
        tweens.add({ targets: this.lock, angle: 18, duration: 60, yoyo: true, repeat: 2 });
        break;
      case 'shield':
        this.raiseShield();
        break;
      case 'disguise':
        this.hero.disguise(true);
        break;
      case 'tag-own':
        this.hero.label('102');
        break;
      case 'tag-other':
        this.hero.label('103');
        break;
      default:
        this.hero.look(c);
    }
  }

  private raiseShield() {
    this.shield.setVisible(true);
    this.paintRoom(true);
    drawLock(this.lock, false, TEAL);
  }

  private paintRoom(fixed: boolean) {
    const g = this.room.clear();
    g.fillStyle(INK).fillRoundedRect(ROOM.x - 8, ROOM.y - 8, ROOM.w + 16, ROOM.h + 16, 14);
    g.fillStyle(fixed ? WALL_FIXED : WALL).fillRoundedRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h, 8);
    g.fillStyle(fixed ? FLOOR_FIXED : FLOOR).fillRoundedRect(
      ROOM.x,
      FLOOR_Y - 8,
      ROOM.w,
      ROOM.y + ROOM.h - FLOOR_Y + 8,
      { tl: 0, tr: 0, bl: 8, br: 8 },
    );
    // Puerta de entrada: de ahí viene la vulnerabilidad.
    g.fillStyle(INK).fillRoundedRect(70, FLOOR_Y - 152, 92, 152, { tl: 46, tr: 46, bl: 0, br: 0 });
  }

  private paintDoor(open: boolean) {
    const g = this.door.clear();
    const r = { tl: 46, tr: 46, bl: 0, br: 0 };
    g.fillStyle(INK).fillRoundedRect(DOOR_X - 10, FLOOR_Y - 162, 112, 162, r);
    if (open) g.fillStyle(0xffe7a8).fillRoundedRect(DOOR_X, FLOOR_Y - 152, 92, 152, r);
    else {
      g.fillStyle(STEEL).fillRoundedRect(DOOR_X, FLOOR_Y - 152, 92, 152, r);
      g.fillStyle(INK).fillCircle(DOOR_X + 16, FLOOR_Y - 70, 6);
    }
  }
}
