// Lógica pura del feedback (sin Phaser): qué efectos corresponden a cada nivel y cuáles se permiten.
// Reglas del SRS §5.1b: sacudida con factor 0–100 %, "reducir destellos", nunca más de 3 destellos
// por segundo (WCAG 2.3.1) y hit-stop ≤ 0,15 s en tiempo real.
export type FeedbackLevel = 'small' | 'fail' | 'medium' | 'large';

export interface FeedbackSettings {
  /** Intensidad de sacudida, 0..1. */
  shake: number;
  reduceFlashes: boolean;
}

export interface FeedbackPlan {
  shake: number; // amplitud relativa 0..1 ya escalada por el ajuste
  flash: boolean;
  particles: number;
  hitStopMs: number;
}

export const MAX_HIT_STOP_MS = 150;
export const MAX_FLASHES_PER_SECOND = 3;

const BASE: Record<
  FeedbackLevel,
  { shake: number; flash: boolean; particles: number; hitStopMs: number }
> = {
  small: { shake: 0, flash: false, particles: 0, hitStopMs: 0 },
  // La defensa detecta un intento equivocado: sacudida corta, sin destello ni partículas.
  fail: { shake: 0.35, flash: false, particles: 0, hitStopMs: 0 },
  medium: { shake: 0.3, flash: true, particles: 9, hitStopMs: 0 },
  large: { shake: 1, flash: true, particles: 12, hitStopMs: 120 },
};

export function clampSettings(s: Partial<FeedbackSettings>): FeedbackSettings {
  const shake =
    typeof s.shake === 'number' && Number.isFinite(s.shake) ? Math.min(1, Math.max(0, s.shake)) : 1;
  return { shake, reduceFlashes: s.reduceFlashes === true };
}

/** Registro de destellos recientes para el límite por segundo. */
export class FlashLimiter {
  private times: number[] = [];
  /** true y lo registra si aún cabe en el límite; false si superaría 3 por segundo. */
  tryFlash(nowMs: number): boolean {
    this.times = this.times.filter((t) => nowMs - t < 1000);
    if (this.times.length >= MAX_FLASHES_PER_SECOND) return false;
    this.times.push(nowMs);
    return true;
  }
}

export function planFeedback(
  level: FeedbackLevel,
  settings: FeedbackSettings,
  nowMs: number,
  limiter: FlashLimiter,
): FeedbackPlan {
  const b = BASE[level];
  const flash = b.flash && !settings.reduceFlashes && limiter.tryFlash(nowMs);
  return {
    shake: b.shake * settings.shake,
    flash,
    particles: b.particles,
    hitStopMs: Math.min(MAX_HIT_STOP_MS, b.hitStopMs),
  };
}

/**
 * Hit-stop en tiempo REAL (no en tiempo de juego, que se detiene con él). Varios golpes seguidos
 * se fusionan en un solo temporizador y la escala de tiempo siempre vuelve a 1.
 */
export class HitStop {
  private until = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(
    private readonly setScale: (scale: number) => void,
    private readonly now: () => number = () => performance.now(),
  ) {}

  start(ms: number): void {
    if (ms <= 0) return;
    const end = this.now() + Math.min(ms, MAX_HIT_STOP_MS);
    this.until = Math.max(this.until, end);
    this.setScale(0);
    if (this.timer === undefined) this.arm();
  }

  private arm() {
    this.timer = setTimeout(
      () => {
        const left = this.until - this.now();
        if (left > 0) return this.arm();
        this.timer = undefined;
        this.setScale(1);
      },
      Math.max(0, this.until - this.now()),
    );
  }

  /** Para el cierre de la escena: nunca deja el juego congelado. */
  dispose(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.setScale(1);
  }
}
