// Diálogos modales accesibles sobre el canvas. TODO contenido entra con textContent (nunca
// innerHTML): textos de niveles, respuestas del tutor y alias son datos y se tratan como texto
// (T6, T16).
export interface PanelLine {
  label?: string;
  text: string;
}

export interface Source {
  label: string;
  url: string;
}

export interface AskResult {
  answer: string;
  blocked: boolean;
  source: Source;
}

export interface PanelOptions {
  title: string;
  lines: PanelLine[];
  source?: Source;
  /** URL del MP3 de Polly; sin ella no hay botón de audio. */
  audioUrl?: string;
  /** Si existe, se muestra "Pregúntale al auditor". Devuelve null si el tutor no está disponible. */
  ask?: (question: string) => Promise<AskResult | null>;
  closeLabel?: string;
  /** Panel apoyado abajo para no tapar el escenario. */
  docked?: boolean;
  onClose: () => void;
}

export interface RankingOptions {
  title: string;
  /** Resumen local; el puntaje oficial lo recalcula el servidor al enviar. */
  summary: string;
  submit: (
    alias: string,
  ) => Promise<{ ok: true; score: number; rank: number } | { ok: false; message: string }>;
  fetchTop: () => Promise<{ alias: string; score: number }[] | null>;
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

const isOwaspUrl = (url: string) =>
  url.startsWith('https://owasp.org/') || url.startsWith('https://cheatsheetseries.owasp.org/');

function sourceLine(src: Source): HTMLParagraphElement {
  const p = el('p', 'source', 'Fuente: ');
  if (isOwaspUrl(src.url)) {
    const a = el('a', undefined, src.label);
    a.href = src.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    p.append(a);
  } else {
    // Un enlace que no sea de OWASP nunca se vuelve clicable (la URL puede venir de la red).
    p.append(document.createTextNode(`${src.label} (${src.url})`));
  }
  return p;
}

function dialogShell(titleId: string, title: string): HTMLElement {
  const dialog = el('div', 'dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', titleId);
  const h = el('h2', undefined, title);
  h.id = titleId;
  dialog.append(h);
  return dialog;
}

/**
 * Monta el modal: un control enfocado al abrir, foco atrapado (Tab/Shift+Tab), Escape, y foco
 * devuelto al cerrar. Solo el modal recibe teclas (Phaser escucha en window).
 */
function mountModal(
  dialog: HTMLElement,
  primary: HTMLElement,
  onClose: () => void,
  beforeClose?: () => void,
  docked = false,
): () => void {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const openedAt = performance.now();
  const overlay = el('div', docked ? 'overlay docked' : 'overlay');
  overlay.append(dialog);

  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    beforeClose?.();
    overlay.remove();
    (previous ?? document.body).focus?.();
    onClose();
  };
  const tryClose = () => {
    if (performance.now() - openedAt >= GUARD_MS) finish();
  };
  primary.addEventListener('click', tryClose);

  const focusables = () =>
    [...dialog.querySelectorAll<HTMLElement>('button, input, textarea, a[href]')].filter(
      (n) => !n.hidden && !(n as HTMLButtonElement).disabled && n.offsetParent !== null,
    );

  overlay.addEventListener('keydown', (e) => {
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
      e.preventDefault(); // Enter mantenido no debe cerrar ni activar botones
    }
  });
  overlay.addEventListener('keyup', (e) => e.stopPropagation());

  document.body.append(overlay);
  primary.focus();
  return finish;
}

/** Abre el panel de explicación y devuelve una función que lo cierra. */
export function openPanel(opts: PanelOptions): () => void {
  const dialog = dialogShell('panel-title', opts.title);
  const body = el('div', opts.docked && opts.lines.length > 1 ? 'columns' : undefined);
  dialog.append(body);
  for (const line of opts.lines) {
    const p = el('p');
    if (line.label) p.append(el('span', 'label', `${line.label}: `));
    p.append(document.createTextNode(line.text));
    body.append(p);
  }
  if (opts.source) dialog.append(sourceLine(opts.source));

  const actions = el('div', 'actions');
  const live = el('div'); // respuestas del tutor
  live.setAttribute('aria-live', 'polite');
  let stopAudio: (() => void) | undefined;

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
    stopAudio = () => player?.pause();
    actions.append(audio);
  }

  const askFn = opts.ask;
  if (askFn) {
    const form = el('div');
    const box = el('textarea');
    box.maxLength = MAX_QUESTION;
    box.setAttribute('aria-label', 'Pregunta para el auditor (máximo 300 caracteres)');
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
      live.replaceChildren(
        el('p', undefined, res.answer),
        el('p', 'ai-note', 'Generado por IA; la fuente oficial es OWASP.'),
        sourceLine(res.source),
      );
    });
    form.append(box, send);
    actions.append(toggle);
    dialog.append(form);
  }

  const close = el('button', 'primary', opts.closeLabel ?? 'Continuar');
  close.type = 'button';
  actions.append(close);
  dialog.append(actions, live);
  return mountModal(dialog, close, opts.onClose, () => stopAudio?.(), opts.docked);
}

/** Diálogo de ranking: alias + envío + top 20. Alias y puntajes se muestran SOLO como texto. */
export function openRanking(opts: RankingOptions): () => void {
  const dialog = dialogShell('ranking-title', opts.title);
  dialog.append(el('p', undefined, opts.summary));

  const form = el('div');
  const label = el('label', undefined, 'Alias (de 3 a 16 caracteres: letras, números, _ y -): ');
  const input = el('input');
  input.type = 'text';
  input.maxLength = 16;
  input.autocomplete = 'off';
  input.autocapitalize = 'none';
  input.spellcheck = false;
  input.id = 'alias-input';
  label.htmlFor = 'alias-input';
  const send = el('button', 'primary', 'Enviar al ranking');
  send.type = 'button';
  form.append(label, input, send);

  const status = el('p');
  status.setAttribute('aria-live', 'polite');
  const board = el('ol');
  const close = el('button', undefined, 'Cerrar');
  close.type = 'button';
  const actions = el('div', 'actions');
  actions.append(close);
  dialog.append(form, status, board, actions);

  const renderTop = async () => {
    const rows = await opts.fetchTop();
    board.replaceChildren();
    if (!rows) {
      status.append(document.createTextNode(' No se pudo cargar el ranking.'));
      return;
    }
    for (const r of rows) board.append(el('li', undefined, `${r.alias}: ${r.score}`));
  };
  send.addEventListener('click', async () => {
    send.disabled = true;
    const res = await opts.submit(input.value.trim());
    if (res.ok) {
      status.textContent = `Puntaje validado por el servidor: ${res.score}. Posición: ${res.rank}.`;
      form.hidden = true;
      await renderTop();
      close.focus();
    } else {
      status.textContent = res.message;
      send.disabled = false;
      input.focus();
    }
  });
  void renderTop();
  return mountModal(dialog, close, opts.onClose);
}
