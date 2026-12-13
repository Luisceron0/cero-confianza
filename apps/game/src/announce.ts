// Lector de pantalla: el lienzo no tiene texto accesible, así que cada pantalla repite en una región
// aria-live los textos que ya muestra (nunca contenido nuevo). Va con textContent: nada de HTML.
let timer: ReturnType<typeof setTimeout> | undefined;

export function announce(text: string): void {
  const region = document.getElementById('sr-status');
  if (!region) return;
  clearTimeout(timer);
  region.textContent = ''; // vaciar primero: un mismo texto dos veces seguidas se anuncia igual
  timer = setTimeout(() => {
    region.textContent = text;
  }, 60);
}

const END = /[.!?:;]$/;

/** Une fragmentos en una frase corrida: cada uno termina en punto y los saltos de línea pasan a pausas. */
export const speak = (...parts: string[]): string =>
  parts
    .map((p) =>
      p.replace(/([.!?:;])?\s*\n\s*/g, (_m, mark: string | undefined) => `${mark ?? '.'} `).trim(),
    )
    .filter(Boolean)
    .map((p) => (END.test(p) ? p : `${p}.`))
    .join(' ');
