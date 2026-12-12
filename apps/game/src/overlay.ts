// Panel modal accesible sobre el canvas. TODO contenido entra con textContent (nunca innerHTML):
// textos de niveles, respuestas del tutor y alias son datos y se tratan como texto (T6, T16).
export interface PanelLine {
  label?: string;
  text: string;
}

export interface AskResult {
  answer: string;
  blocked: boolean;
  source: { label: string; url: string };
}

export interface PanelOptions {
  title: string;
  lines: PanelLine[];
  source?: { label: string; url: string };
  /** URL del MP3 de Polly; sin ella no hay botón de audio. */
  audioUrl?: string;
  /** Si existe, se muestra "Pregúntale al auditor". Devuelve null si el tutor no está disponible. */
  ask?: (question: string) => Promise<AskResult | null>;
  closeLabel?: string;
  onClose: () => void;
}

const MAX_QUESTION = 300;
const GUARD_MS = 250; // ignora la tecla que abrió el panel (p. ej. Espacio se activa al soltar)

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function isOwaspUrl(url: string): boolean {
  return (
    url.startsWith('https://owasp.org/') || url.startsWith('https://cheatsheetseries.owasp.org/')
  );
}

function sourceLine(src: { label: string; url: string }): HTMLParagraphElement {
  const p = el('p', 'source', 'Fuente: ');
  if (isOwaspUrl(src.url)) {
    const a = el('a', undefined, src.label);
    a.href = src.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    p.append(a);
  } else {
    p.append(document.createTextNode(`${src.label} (${src.url})`));
  }
  return p;
}

/** Abre el panel y devuelve una función que lo cierra. */
export function openPanel(opts: PanelOptions): () => void {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const openedAt = performance.now();

  const overlay = el('div', 'overlay');
  const dialog = el('div', 'dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  const h = el('h2', undefined, opts.title);
  h.id = 'panel-title';
  dialog.setAttribute('aria-labelledby', 'panel-title');
  dialog.append(h);
  for (const line of opts.lines) {
    const p = el('p');
    if (line.label) p.append(el('span', 'label', `${line.label}: `));
    p.append(document.createTextNode(line.text));
    dialog.append(p);
  }
  if (opts.source) dialog.append(sourceLine(opts.source));

  const actions = el('div', 'actions');
  const live = el('div'); // respuestas del tutor
  live.setAttribute('aria-live', 'polite');

  if (opts.audioUrl) {
    const url = opts.audioUrl;
    const audio = el('button', undefined, 'Escuchar');
    audio.type = 'button';
    let player: HTMLAudioElement | undefined;
    audio.addEventListener('click', () => {
      player ??= new Audio(url);
      player.currentTime = 0;
      void player.play().catch(() => audio.remove()); // sin audio disponible: se oculta el botón
    });
    actions.append(audio);
    dialog.addEventListener('close-panel', () => player?.pause());
  }

  const askFn = opts.ask;
  if (askFn) {
    const form = el('div');
    const label = el('p', undefined, 'Pregúntale al auditor (máximo 300 caracteres):');
    const box = el('textarea');
    box.maxLength = MAX_QUESTION;
    box.setAttribute('aria-label', 'Pregunta para el auditor');
    const send = el('button', undefined, 'Preguntar');
    send.type = 'button';
    const toggle = el('button', undefined, 'Pregúntale al auditor');
    toggle.type = 'button';
    form.hidden = true;
    toggle.addEventListener('click', () => {
      form.hidden = false;
      toggle.hidden = true;
      box.focus();
    });
    send.addEventListener('click', async () => {
      const q = box.value.trim();
      if (!q) return;
      send.disabled = true;
      live.replaceChildren(el('p', 'ai-note', 'Consultando…'));
      const res = await askFn(q).catch(() => null);
      send.disabled = false;
      if (!res) {
        // Tutor no disponible: se oculta y el juego sigue igual (RF-009).
        form.hidden = true;
        toggle.hidden = true;
        live.replaceChildren(
          el('p', 'ai-note', 'El tutor no está disponible ahora. Puedes seguir jugando.'),
        );
        return;
      }
      const out = [
        el('p', undefined, res.answer),
        el('p', 'ai-note', 'Generado por IA; la fuente oficial es OWASP.'),
        sourceLine(res.source),
      ];
      live.replaceChildren(...out);
    });
    form.append(label, box, send);
    actions.append(toggle);
    dialog.append(form);
  }

  const close = el('button', 'primary', opts.closeLabel ?? 'Continuar');
  close.type = 'button';
  actions.append(close);
  dialog.append(actions, live);
  overlay.append(dialog);

  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    dialog.dispatchEvent(new Event('close-panel'));
    overlay.remove();
    // El foco vuelve a la pantalla de abajo (pila de pantallas).
    (previous ?? document.body).focus?.();
    opts.onClose();
  };
  const tryClose = () => {
    if (performance.now() - openedAt >= GUARD_MS) finish();
  };
  close.addEventListener('click', tryClose);

  const focusables = () =>
    [...dialog.querySelectorAll<HTMLElement>('button, textarea, a[href]')].filter(
      (n) => !n.hidden && !(n as HTMLButtonElement).disabled && n.offsetParent !== null,
    );

  overlay.addEventListener('keydown', (e) => {
    // Solo el modal recibe teclas: Phaser escucha en window y no debe verlas.
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      tryClose();
    } else if (e.key === 'Tab') {
      const f = focusables();
      const first = f[0];
      const last = f[f.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    } else if (e.key === 'Enter' && e.repeat) {
      e.preventDefault(); // Enter mantenido no debe cerrar el panel ni activar botones
    }
  });
  overlay.addEventListener('keyup', (e) => e.stopPropagation());

  document.body.append(overlay);
  close.focus(); // un control enfocado al abrir
  return finish;
}
