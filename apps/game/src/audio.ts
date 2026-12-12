// Audio pregenerado con Polly (RF-007). El juego nunca llama a Polly: solo reproduce MP3 estáticos.
type Manifest = Record<string, string>;
let manifest: Promise<Manifest> | undefined;

/** `audio/manifest.json` siempre existe (vacío si no se generó audio); un fallo = sin audio, no un error. */
export function loadManifest(): Promise<Manifest> {
  manifest ??= fetch('/audio/manifest.json')
    .then((r) => (r.ok ? (r.json() as Promise<unknown>) : {}))
    .then((j) => (j && typeof j === 'object' ? (j as Manifest) : {}))
    .catch(() => ({}));
  return manifest;
}

export async function audioUrlFor(id: string): Promise<string | undefined> {
  const file = (await loadManifest())[id];
  // Solo nombres de archivo generados por el script (hash + .mp3): nada de rutas arbitrarias.
  return file && /^[0-9a-f]{24}\.mp3$/.test(file) ? `/audio/${file}` : undefined;
}
