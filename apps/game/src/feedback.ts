import Phaser from 'phaser';
import { FlashLimiter, HitStop, planFeedback, type FeedbackLevel } from './feedback-core.js';
import { loadSettings } from './settings.js';

const limiter = new FlashLimiter();

/**
 * Único punto de feedback: `feedback(escena, nivel, pos)`. Los efectos visuales usan aleatoriedad
 * visual propia (Phaser.Math), separada del PRNG con semilla de la partida.
 */
export function feedback(scene: Phaser.Scene, level: FeedbackLevel, x: number, y: number): void {
  const plan = planFeedback(level, loadSettings(), performance.now(), limiter);
  const cam = scene.cameras.main;
  if (plan.shake > 0) cam.shake(180, 0.012 * plan.shake);
  if (plan.flash) cam.flash(120, 255, 209, 102);
  for (let i = 0; i < plan.particles; i++) {
    const dot = scene.add.rectangle(x, y, 8, 8, 0xffd166).setDepth(5);
    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
    const dist = Phaser.Math.Between(40, 110);
    scene.tweens.add({
      targets: dot,
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist,
      alpha: 0,
      duration: 450,
      onComplete: () => dot.destroy(),
    });
  }
  if (plan.hitStopMs > 0) {
    const stop = new HitStop((scale) => {
      scene.tweens.timeScale = scale || 0.0001;
    });
    stop.start(plan.hitStopMs);
    scene.events.once('shutdown', () => stop.dispose());
  }
}
