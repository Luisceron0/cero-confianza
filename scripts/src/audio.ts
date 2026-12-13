import { createHash } from 'node:crypto';
import type { Level } from '@cero-confianza/core';

export interface Narration {
  /** Clave estable que usa el juego para encontrar el audio. */
  id: string;
  text: string;
}

/** Textos a narrar: exactamente lo que muestran los paneles (encuentros) y las explicaciones de arreglos. */
export function collectNarrations(levels: readonly Level[]): Narration[] {
  const out: Narration[] = [];
  for (const level of levels) {
    for (const e of level.encounters) {
      out.push({
        id: `enc:${level.id}:${e.id}`,
        text: `${e.weakness}. ${e.whyFailed} ${e.howItWorks}`,
      });
    }
    for (const f of level.fixes) {
      for (const o of f.options) {
        // El arreglo correcto se narra con el mismo texto que muestra el panel (qué, por qué, cuándo).
        const d = o.correct ? f.detail : undefined;
        out.push({
          id: `fix:${level.id}:${f.id}:${o.id}`,
          text: d ? `${d.what} ${d.why} ${d.when}` : o.explanation,
        });
      }
    }
  }
  return out;
}

/** Nombre de archivo = hash del texto y la voz: si el texto no cambia, no se resintetiza. */
export function audioFileName(text: string, voice: string): string {
  return `${createHash('sha256').update(`${voice}\n${text}`).digest('hex').slice(0, 24)}.mp3`;
}

export interface Plan {
  /** id → archivo (para el manifiesto que lee el juego). */
  manifest: Record<string, string>;
  /** Archivos que faltan y hay que sintetizar. */
  missing: { file: string; text: string }[];
}

export function plan(
  narrations: readonly Narration[],
  voice: string,
  exists: (file: string) => boolean,
): Plan {
  const manifest: Record<string, string> = {};
  const missing = new Map<string, string>();
  for (const n of narrations) {
    const file = audioFileName(n.text, voice);
    manifest[n.id] = file;
    if (!exists(file)) missing.set(file, n.text);
  }
  return { manifest, missing: [...missing].map(([file, text]) => ({ file, text })) };
}

export async function synthesizeMissing(
  p: Plan,
  synth: (text: string) => Promise<Uint8Array>,
  write: (file: string, data: Uint8Array) => void,
): Promise<number> {
  for (const m of p.missing) write(m.file, await synth(m.text));
  return p.missing.length;
}
