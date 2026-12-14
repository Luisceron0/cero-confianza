import './zod-config.js'; // debe ir primero: ver el comentario del módulo
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import Phaser from 'phaser';
import { warmUp } from './api.js';
import { EncounterScene } from './scenes/EncounterScene.js';
import { LostScene } from './scenes/LostScene.js';
import { MapScene } from './scenes/MapScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { ResultScene } from './scenes/ResultScene.js';
import { FONT, H, RENDER, W } from './theme.js';

warmUp();

// El canvas no espera a la tipografía: se carga antes de dibujar. Si falla, se usa la del sistema.
await Promise.race([
  document.fonts.load(`450 20px ${FONT}`, 'áéíóúñ¿¡').catch(() => undefined),
  new Promise((r) => setTimeout(r, 2500)),
]);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W * RENDER,
  height: H * RENDER,
  backgroundColor: '#141b34',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [MenuScene, MapScene, EncounterScene, ResultScene, LostScene],
});

// Solo en desarrollo (smoke test con Playwright); nunca en el build de producción.
if (import.meta.env.DEV) Object.assign(window, { game });
