// PRNG con semilla (mulberry32). Estado = un entero de 32 bits, así cabe en el estado
// serializable de la partida y el servidor reproduce exactamente la misma secuencia.
export interface Rng {
  /** Siguiente valor en [0, 1). */
  next(): number;
  /** Entero en [0, n). */
  nextInt(n: number): number;
  /** Estado actual (para serializar). */
  state(): number;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, nextInt: (n) => Math.floor(next() * n), state: () => s };
}

/** Fisher-Yates con el generador de la partida; no muta la entrada. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
