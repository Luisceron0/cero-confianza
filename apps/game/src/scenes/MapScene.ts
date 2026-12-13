import Phaser from 'phaser';
import { motionReduced } from '../settings.js';
import { currentScore, getSession, nodeStatuses, pathOf, type NodeStatus } from '../session.js';
import { announce, speak } from '../announce.js';
import { Hero } from '../stage/hero.js';
import { makeProp, makeVault } from '../stage/props.js';
import {
  ACCENT,
  BAD,
  CORAL,
  EDGE,
  FLOOR,
  FLOOR_BROKEN,
  FLOOR_DARK,
  FLOOR_FIXED,
  FOCUS,
  GOOD,
  INK,
  MUTED,
  RENDER,
  setupCamera,
  SIZE_BODY,
  SIZE_SMALL,
  style,
  TEXT,
  W,
  WALL,
  WALL_BROKEN,
  WALL_DARK,
  WALL_FIXED,
} from '../theme.js';
import { fadeIn, footer, header } from '../ui.js';

const LABEL: Record<NodeStatus, string> = {
  active: 'Por cruzar',
  current: 'Estás aquí',
  broken: 'Rota',
  fixed: 'Arreglada',
};
const COLOR: Record<NodeStatus, string> = {
  active: MUTED,
  current: ACCENT,
  broken: BAD,
  fixed: GOOD,
};
const ROOM_COLORS: Record<NodeStatus, [wall: number, floor: number]> = {
  active: [WALL_DARK, FLOOR_DARK],
  current: [WALL, FLOOR],
  broken: [WALL_BROKEN, FLOOR_BROKEN],
  fixed: [WALL_FIXED, FLOOR_FIXED],
};

/** Ícono de estado: cada uno con forma propia, para no depender del color. */
function statusIcon(g: Phaser.GameObjects.Graphics, st: NodeStatus, x: number, y: number) {
  if (st === 'active') g.lineStyle(3, EDGE).strokeCircle(x, y, 8);
  else if (st === 'current') g.fillStyle(FOCUS).fillTriangle(x - 7, y - 9, x - 7, y + 9, x + 9, y);
  else if (st === 'broken')
    g.lineStyle(4, 0xff9a8c)
      .lineBetween(x - 7, y - 7, x + 7, y + 7)
      .lineBetween(x - 7, y + 7, x + 7, y - 7);
  else
    g.lineStyle(4, 0x8be3ae)
      .lineBetween(x - 8, y, x - 2, y + 7)
      .lineBetween(x - 2, y + 7, x + 9, y - 8);
}

/** El sistema completo: un edificio en corte, una habitación por nodo. */
export class MapScene extends Phaser.Scene {
  constructor() {
    super('map');
  }

  create() {
    setupCamera(this);
    fadeIn(this);
    const s = getSession();
    const path = pathOf(s.level);
    const statuses = nodeStatuses(s);
    const attack = s.state.phase === 'attack';
    const cur = Math.max(0, path.indexOf(s.state.nodeId));

    header(this, s.level.owaspCategory, currentScore(), s.state.errors);
    const first = s.moves.length === 0;
    const heading = attack
      ? 'Pasada de ataque: ábrete camino'
      : 'Pasada de defensa: detén a la vulnerabilidad';
    const intro = first
      ? s.level.playerIs
      : attack
        ? 'Las defensas están rotas. El rastro coral muestra por dónde has pasado.'
        : 'El sistema está en revisión. Elige el arreglo correcto en cada habitación marcada.';
    this.add.text(40, 62, heading, style(34, attack ? ACCENT : GOOD, undefined, 750));
    this.add.text(40, 112, intro, style(SIZE_BODY, TEXT, 1120));

    const gap = 8;
    const x0 = 40;
    const rw = (W - 80 - gap * (path.length - 1)) / path.length;
    const top = 264;
    const rh = 216;
    const floorY = top + rh - 26;

    const g = this.add.graphics();
    // Azotea, muros y suelo del edificio.
    g.fillStyle(INK).fillRoundedRect(x0 - 12, top - 14, W - 80 + 24, rh + 28, 12);
    g.fillStyle(INK)
      .fillRect(x0 + 60, top - 44, 90, 34)
      .fillRect(W - 250, top - 62, 14, 52);
    g.fillStyle(FOCUS).fillCircle(W - 243, top - 66, 6);
    g.fillStyle(0x0f1529).fillRect(-400, top + rh + 14, W + 800, 4);

    const centers: number[] = [];
    path.forEach((id, i) => {
      const node = s.level.nodes.find((n) => n.id === id);
      const st = statuses.get(id) ?? 'active';
      const x = x0 + i * (rw + gap);
      const cx = x + rw / 2;
      centers.push(cx);
      const [wall, floor] = ROOM_COLORS[st];
      g.fillStyle(wall).fillRect(x, top, rw, rh);
      g.fillStyle(floor).fillRect(x, floorY - 4, rw, 30);
      // Vano entre habitaciones.
      if (i > 0) g.fillStyle(wall).fillRect(x - gap, floorY - 66, gap, 66);

      const enc = s.level.encounters.find((e) => e.id === node?.encounterId);
      const prop = enc
        ? makeProp(this, enc.stage, cx + 18, floorY).root
        : makeVault(this, cx, floorY);
      prop.setScale(0.6).setAlpha(st === 'active' ? 0.55 : 1);
      if (st === 'current') g.lineStyle(5, FOCUS).strokeRect(x + 2, top + 2, rw - 4, rh - 4);

      this.add
        .text(
          cx,
          top + rh + 34,
          node?.name ?? id,
          style(20, st === 'active' ? MUTED : TEXT, rw - 8, 700),
        )
        .setOrigin(0.5, 0)
        .setAlign('center');
      const label = this.add
        .text(cx + 14, top + rh + 102, LABEL[st], style(SIZE_SMALL, COLOR[st], undefined, 600))
        .setOrigin(0.5);
      statusIcon(g, st, cx - label.width / 2 - 4, top + rh + 102);
    });

    // Rastro: en el ataque, hasta donde has llegado; en la defensa, el recorrido completo que hubo.
    const to = attack ? cur : path.length - 1;
    const trail = this.add.graphics();
    const endX = attack ? (centers[cur] ?? x0) - 72 : (centers[to] ?? x0);
    for (let x = x0 + 10; x < endX; x += 18) trail.fillStyle(CORAL).fillCircle(x, floorY - 14, 4);

    const heroX = (centers[cur] ?? x0) - 70;
    const hero = new Hero(this, heroX, floorY, s.level.avatar).setScale(0.64);
    const reduced = motionReduced();
    if (!reduced) {
      hero.breathe();
      if (attack && cur > 0) {
        // Llega caminando desde la habitación que acaba de cruzar.
        hero.x = centers[cur - 1] ?? heroX;
        this.tweens.add({ targets: hero, x: heroX, duration: 520, ease: 'Sine.easeInOut' });
      }
    }

    this.add
      .text(W / 2, 655, 'Enter: entrar a la habitación', style(26, ACCENT, undefined, 700))
      .setOrigin(0.5);
    footer(this, 'Enter, Espacio o clic para continuar.');
    const here = s.level.nodes.find((n) => n.id === s.state.nodeId)?.name ?? '';
    announce(
      speak(
        s.level.owaspCategory,
        heading,
        intro,
        `${here}: Estás aquí.`,
        'Enter: entrar a la habitación.',
      ),
    );

    let leaving = false;
    const go = () => {
      if (leaving) return;
      leaving = true;
      if (reduced) {
        this.scene.start('encounter');
        return;
      }
      const cam = this.cameras.main;
      cam.pan(centers[cur] ?? W / 2, top + rh / 2, 240, 'Sine.easeIn');
      cam.zoomTo(RENDER * 2.6, 240, 'Sine.easeIn');
      this.time.delayedCall(240, () => this.scene.start('encounter'));
    };
    const onKey = (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && go();
    this.input.keyboard?.on('keydown', onKey);
    this.input.on('pointerdown', go);
    this.events.once('shutdown', () => {
      this.input.keyboard?.off('keydown', onKey);
      this.input.off('pointerdown', go);
    });
  }
}
