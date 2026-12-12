import './zod-config.js'; // debe ir primero: ver el comentario del módulo
import Phaser from 'phaser';
import { EncounterScene } from './scenes/EncounterScene.js';
import { MapScene } from './scenes/MapScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { ResultScene } from './scenes/ResultScene.js';
import { H, W } from './theme.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#14161f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [MenuScene, MapScene, EncounterScene, ResultScene],
});

// Solo en desarrollo (smoke test con Playwright); nunca en el build de producción.
if (import.meta.env.DEV) Object.assign(window, { game });
