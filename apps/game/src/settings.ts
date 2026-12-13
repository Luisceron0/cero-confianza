import { clampSettings, type FeedbackSettings } from './feedback-core.js';

const KEY = 'cc-settings-v1';

/** Con movimiento reducido las jugadas muestran su resultado sin recorrido animado. */
export function motionReduced(): boolean {
  return reducedMotionPreferred();
}

function reducedMotionPreferred(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Ajustes guardados; si no hay, se respeta la preferencia de movimiento reducido del sistema. */
export function loadSettings(): FeedbackSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return clampSettings(JSON.parse(raw) as Partial<FeedbackSettings>);
  } catch {
    // almacenamiento no disponible o corrupto: se usan los valores por defecto
  }
  return reducedMotionPreferred()
    ? { shake: 0, reduceFlashes: true }
    : { shake: 1, reduceFlashes: false };
}

export function saveSettings(s: FeedbackSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // sin persistencia: el ajuste vale para esta sesión
  }
}

/** Ciclo de la sacudida: 100 % → 50 % → 0 % → 100 %. */
export function nextShake(shake: number): number {
  return shake > 0.5 ? 0.5 : shake > 0 ? 0 : 1;
}
