import Phaser from 'phaser';
import { choose, getSession } from '../session.js';
import { ACCENT, BAD, GOOD, INK_TEXT, SIZE_BODY, style, setupCamera, TEXT, W } from '../theme.js';
import { announce, speak } from '../announce.js';
import { apiEnabled, ask } from '../api.js';
import { audioUrlFor } from '../audio.js';
import { feedback } from '../feedback.js';
import { openPanel, type PanelOptions } from '../overlay.js';
import { StageView, FLOOR_Y } from '../stage/stage-view.js';
import { PROP_X } from '../stage/choreography.js';
import { createChoiceList, fadeIn, footer, header, type ChoiceList } from '../ui.js';

/** Un encuentro (pasada de ataque) o una elección de arreglo (pasada de defensa). */
export class EncounterScene extends Phaser.Scene {
  private list: ChoiceList | null = null;
  /** Voz del juego: pregunta, pista o resultado. */
  private narration: Phaser.GameObjects.Text | null = null;
  private stage: StageView | null = null;
  /** Globo de pista abierto sobre un objeto del escenario (carta examinada). */
  private bubble: { index: number; button: Phaser.GameObjects.Text } | null = null;
  /** Pregunta mostrada antes de examinar un objeto, para restaurarla al cerrar la pista. */
  private question = '';
  private listY = 480;

  constructor() {
    super('encounter');
  }

  init() {
    // Reinicio de estado de escena (la instancia se reutiliza).
    this.list = null;
    this.narration = null;
    this.stage = null;
    this.bubble = null;
    this.question = '';
  }

  create() {
    setupCamera(this);
    fadeIn(this);
    const s = getSession();
    const p = s.state.pending;
    if (!p) {
      this.scene.start('result');
      return;
    }
    const node = s.level.nodes.find((n) => n.id === s.state.nodeId);
    const refreshHeader = header(this, `${s.level.owaspCategory} · ${node?.name ?? ''}`);

    const enc = p.kind === 'card' ? s.level.encounters.find((e) => e.id === p.refId) : undefined;
    const fix = p.kind === 'fix' ? s.level.fixes.find((f) => f.id === p.refId) : undefined;

    // En la pasada de defensa se vuelve a la misma habitación donde ocurrió el ataque.
    const room = enc ?? s.level.encounters.find((e) => e.id === node?.encounterId);
    if (!room) throw new Error('decisión sin escenario');
    const nextId = s.level.edges.find((e) => e.from === s.state.nodeId)?.to;
    const stage = new StageView(this, {
      stage: room.stage,
      avatar: s.level.avatar,
      defenseName: room.defenseName,
      nextName: s.level.nodes.find((n) => n.id === nextId)?.name ?? '',
    });
    this.stage = stage;

    let question: string;
    let items: { label: string }[];
    if (enc) {
      question = enc.teaching
        ? `Encuentro de práctica, no puntúa ni resta. ${enc.weakness}\n¿Cómo cruzas esta defensa?`
        : '¿Cómo cruzas esta defensa?';
      items = p.order.map((id) => ({ label: enc.cards.find((c) => c.id === id)?.label ?? id }));
    } else if (fix) {
      question = 'La vulnerabilidad va a intentarlo otra vez. ¿Qué arreglo corrige la causa raíz?';
      items = p.order.map((id) => ({ label: fix.options.find((o) => o.id === id)?.label ?? id }));
    } else {
      throw new Error('decisión sin datos');
    }
    const narration = this.add.text(40, 404, question, style(SIZE_BODY, TEXT, W - 80));
    this.narration = narration;
    this.question = question;
    // La pregunta nunca pisa las tarjetas: si es larga, baja el cuerpo (hasta 20 px) y las tarjetas se corren.
    for (let size = SIZE_BODY; narration.height > 72 && size > 20;) narration.setFontSize(--size);
    const listY = Math.max(480, narration.y + narration.height + 12);
    this.listY = listY;
    // Objetos clicables del escenario: elegir con un clic es elegir la carta (solo ataque).
    const spotsOf = (i: number): readonly string[] =>
      enc?.cards.find((c) => c.id === p.order[i])?.spots ?? [];
    const hasSpots = items.some((_, i) => spotsOf(i).length > 0);
    const inspectOf = (i: number): string | undefined =>
      enc?.cards.find((c) => c.id === p.order[i])?.inspect;
    const canInspect = items.some((_, i) => inspectOf(i));
    footer(
      this,
      canInspect
        ? 'Haz clic en un objeto para examinarlo (I con el teclado) y luego prueba. Flechas o números también eligen.'
        : hasSpots
          ? 'Flechas o números para elegir, o haz clic en los objetos del escenario. Enter confirma o salta la animación.'
          : 'Flechas o números para elegir. Enter para confirmar o saltar la animación.',
    );

    const zones: Phaser.GameObjects.Zone[][] = items.map(() => []);
    const dropZones = (i: number) => {
      zones[i]?.forEach((z) => z.destroy());
      if (zones[i]) zones[i] = [];
    };
    const area = {
      x: 40,
      y: listY,
      maxBottom: 676,
      width: W - 80,
      cols: items.length === 3 ? 3 : 2,
      onFocus: (i: number) => {
        stage.highlight(spotsOf(i));
        if (this.bubble && this.bubble.index !== i) this.hideBubble();
      },
    };
    this.list = createChoiceList(this, items, area, (i) => {
      const id = p.order[i];
      if (id === undefined) return;
      const out = choose({ kind: p.kind, id });
      const motion = enc?.cards.find((c) => c.id === id)?.motion;
      refreshHeader();
      this.hideBubble();
      stage.highlight([]);
      if (!out.correct) stage.mark(spotsOf(i));
      if (out.correct) zones.forEach((_, k) => dropZones(k));
      else dropZones(i);
      if (!out.correct) {
        const lost = getSession().state.phase === 'lost';
        if (lost) {
          // Tercer fallo: la alarma salta. Se ve la última pista y su animación, luego la pantalla de derrota.
          this.list?.destroy();
          this.list = null;
        } else this.list?.disable(i);
        feedback(this, enc ? 'fail' : 'small', W / 2, 600);
        const prefix = enc ? 'Pista' : 'Ese arreglo no la detiene';
        this.narrate(`${prefix}: ${out.text}`, BAD);
        announce(speak(`${prefix}: ${out.text}`, this.list?.describeFocus() ?? ''));
        if (lost) {
          stage.perform(motion ?? 'slip', () =>
            this.time.delayedCall(700, () => this.scene.start('lost')),
          );
        } else stage.perform(motion ?? 'slip');
        return;
      }
      this.list?.destroy();
      this.list = null;
      narration
        .setFontSize(28)
        .setColor(enc ? ACCENT : GOOD)
        .setText(enc ? (enc.cards.find((c) => c.id === id)?.label ?? '') : out.text);
      announce(narration.text);
      const skip = (e?: KeyboardEvent) => {
        if (!e?.repeat) stage.finish();
      };
      // Se registra un instante después para que la tecla que eligió no salte su propia animación.
      this.time.delayedCall(80, () => {
        if (!stage.busy) return;
        this.input.keyboard?.on('keydown-ENTER', skip);
        this.input.keyboard?.on('keydown-SPACE', skip);
        this.input.on('pointerdown', skip);
      });
      stage.perform(motion ?? 'crash', () => {
        this.input.keyboard?.off('keydown-ENTER', skip);
        this.input.keyboard?.off('keydown-SPACE', skip);
        this.input.off('pointerdown', skip);
        this.resolve(enc, fix, id, out.text);
      });
    });
    // Examinar no cuesta nada: enfoca la carta, muestra la pista y ofrece probar ahí.
    const inspect = (i: number) => {
      const clue = inspectOf(i);
      if (!clue || !this.list) return;
      this.hideBubble();
      this.list.focusItem(i);
      this.showBubble(i, clue, () => this.list?.pick(i));
      announce(speak(clue, 'Pulsa Enter o el botón Probar aquí para intentarlo.'));
    };
    this.input.keyboard?.on('keydown-I', (e: KeyboardEvent) => {
      if (e.repeat || !this.list) return;
      const i = this.list.focused();
      inspect(i);
    });
    this.events.once('shutdown', () => this.input.keyboard?.off('keydown-I'));
    items.forEach((_, i) =>
      spotsOf(i).forEach((id) => {
        const b = stage.spotBounds(id);
        if (!b) return;
        const z = this.add
          .zone(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h)
          .setInteractive({ useHandCursor: true });
        // Con una pista abierta, cruzar otros objetos hacia el botón no cambia el foco ni la cierra.
        z.on('pointerover', () => !this.bubble && this.list?.focusItem(i));
        z.on('pointerdown', () => {
          if (inspectOf(i)) inspect(i);
          else this.list?.pick(i);
        });
        zones[i]?.push(z);
      }),
    );
    announce(
      speak(node?.name ?? '', `Defensa: ${room.defenseName}.`, question, this.list.describeFocus()),
    );
  }

  private hideBubble() {
    if (!this.bubble) return;
    this.bubble.button.destroy();
    this.bubble = null;
    // Se devuelve la pregunta con su ancho completo: la pista no deja restos.
    this.narrate(this.question, TEXT);
  }

  /** Escribe en la línea entre el escenario y las tarjetas; si el texto es largo, baja hasta 18 px. */
  private narrate(text: string, color: string, width = W - 80) {
    const t = this.narration;
    if (!t) return;
    t.setFontSize(SIZE_BODY).setColor(color).setWordWrapWidth(width).setText(text);
    for (let size = SIZE_BODY; t.y + t.height > this.listY - 6 && size > 18;) t.setFontSize(--size);
  }

  /**
   * La pista ocupa la línea de la pregunta, fuera del escenario: así nunca tapa los objetos que aún se
   * pueden examinar. El botón queda a la derecha.
   */
  private showBubble(index: number, clue: string, onTry: () => void) {
    const btn = this.add
      .text(W - 40, 404, 'Probar aquí (Enter)', style(20, INK_TEXT, undefined, 700))
      .setOrigin(1, 0)
      .setPadding(14, 6, 14, 6)
      .setBackgroundColor('#ffd166')
      .setInteractive({ useHandCursor: true });
    btn.on('pointerdown', onTry);
    this.narrate(`Examinas: ${clue}`, ACCENT, W - 80 - btn.width - 24);
    this.bubble = { index, button: btn };
  }

  private resolve(
    enc: ReturnType<typeof getSession>['level']['encounters'][number] | undefined,
    fix: ReturnType<typeof getSession>['level']['fixes'][number] | undefined,
    optionId: string,
    explanation: string,
  ) {
    // Defensa atravesada = medio; arreglo correcto (la vulnerabilidad se estrella) = grande.
    feedback(
      this,
      enc ? 'medium' : 'large',
      enc ? (this.stage?.hero.x ?? PROP_X) : PROP_X - 130,
      FLOOR_Y - 60,
    );
    const s = getSession();
    const audioId = enc
      ? `enc:${s.level.id}:${enc.id}`
      : `fix:${s.level.id}:${fix?.id ?? ''}:${optionId}`;
    const next = () => {
      this.scene.start(getSession().state.phase === 'done' ? 'result' : 'map');
    };
    // Panel como overlay HTML (solo texto). Si el audio no existe, simplemente no hay botón.
    void audioUrlFor(audioId).then((audioUrl) => {
      const source = (enc ?? fix)?.source;
      const opts: PanelOptions = {
        title: enc
          ? `Defensa atravesada: ${enc.defenseName}`
          : 'Arreglo correcto: la vulnerabilidad se estrella',
        lines: enc
          ? [
              { label: 'Debilidad', text: enc.weakness },
              { label: 'Por qué falló', text: enc.whyFailed },
              { label: 'Cómo debe funcionar', text: enc.howItWorks },
            ]
          : fix?.detail
            ? [
                { label: 'Qué hace', text: fix.detail.what },
                { label: 'Por qué funciona', text: fix.detail.why },
                { label: 'Cuándo aplica y sus límites', text: fix.detail.when },
              ]
            : [{ text: explanation }],
        onClose: next,
        // Abajo y a lo ancho: la escena resuelta queda a la vista mientras se lee.
        docked: true,
      };
      if (source) opts.source = source;
      const token = s.token;
      const nodeId = s.state.nodeId;
      if (token && enc && apiEnabled) opts.ask = (q) => ask(token, nodeId, q);
      if (audioUrl) opts.audioUrl = audioUrl;
      // Si la escena cambió mientras se cargaba el audio, no se abre un panel huérfano.
      if (!this.scene.isActive()) return;
      this.narration?.setVisible(false); // el panel ya lo explica
      openPanel(opts);
    });
  }
}
