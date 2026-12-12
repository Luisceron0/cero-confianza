import Phaser from 'phaser';
import { choose, currentScore, getSession } from '../session.js';
import { ACCENT, BAD, BG, GOOD, MUTED, SIZE_BODY, SIZE_SMALL, style, TEXT, W } from '../theme.js';
import { createChoiceList, footer, type ChoiceList } from '../ui.js';

/** Un encuentro (pasada de ataque) o una elección de arreglo (pasada de defensa). */
export class EncounterScene extends Phaser.Scene {
  private list: ChoiceList | null = null;
  private feedback: Phaser.GameObjects.Text | null = null;

  constructor() {
    super('encounter');
  }

  init() {
    // Reinicio de estado de escena (la instancia se reutiliza).
    this.list = null;
    this.feedback = null;
  }

  create() {
    this.cameras.main.setBackgroundColor(BG);
    const s = getSession();
    const p = s.state.pending;
    if (!p) {
      this.scene.start('result');
      return;
    }
    const node = s.level.nodes.find((n) => n.id === s.state.nodeId);
    this.add.text(
      40,
      24,
      `${s.level.owaspCategory} · ${node?.name ?? ''}`,
      style(SIZE_BODY, MUTED),
    );
    this.add
      .text(W - 40, 24, `Puntaje: ${currentScore()}   Errores: ${s.state.errors}`, style(SIZE_BODY))
      .setOrigin(1, 0);

    const enc = p.kind === 'card' ? s.level.encounters.find((e) => e.id === p.refId) : undefined;
    const fix = p.kind === 'fix' ? s.level.fixes.find((f) => f.id === p.refId) : undefined;

    let headline: string;
    let items: { label: string }[];
    if (enc) {
      headline = `Defensa: ${enc.defenseName}`;
      if (enc.teaching)
        headline += `\nDebilidad: ${enc.weakness}\n(Encuentro de práctica: no puntúa ni resta.)`;
      headline += '\n¿Cómo la atraviesa tu dato?';
      items = p.order.map((id) => ({ label: enc.cards.find((c) => c.id === id)?.label ?? id }));
    } else if (fix) {
      headline = 'Sistema en revisión. ¿Qué arreglo corrige la causa raíz?';
      items = p.order.map((id) => ({ label: fix.options.find((o) => o.id === id)?.label ?? id }));
    } else {
      throw new Error('decisión sin datos');
    }
    this.add.text(40, 70, headline, style(SIZE_BODY + 2, ACCENT, W - 80));
    const listTop = enc?.teaching ? 220 : 160;
    this.feedback = this.add.text(40, 540, '', style(SIZE_BODY, TEXT, W - 80));
    footer(this, 'Flechas o números para elegir · Enter para confirmar.');

    this.list = createChoiceList(this, items, { x: 40, y: listTop, width: W - 80 }, (i) => {
      const id = p.order[i];
      if (id === undefined) return;
      const out = choose({ kind: p.kind, id });
      if (!out.correct) {
        this.list?.disable(i);
        const prefix = p.kind === 'card' ? 'Pista' : 'Ese arreglo no funciona';
        this.feedback?.setColor(BAD).setText(`${prefix}: ${out.text}`);
        return;
      }
      this.resolve(enc, fix, out.text);
    });
  }

  private resolve(
    enc: ReturnType<typeof getSession>['level']['encounters'][number] | undefined,
    fix: ReturnType<typeof getSession>['level']['fixes'][number] | undefined,
    explanation: string,
  ) {
    this.list?.destroy();
    this.list = null;
    this.feedback?.destroy();
    const source = (enc ?? fix)?.source;
    const body = enc
      ? `Por qué falló: ${enc.whyFailed}\nCómo debe funcionar: ${enc.howItWorks}`
      : `Correcto. ${explanation}`;
    this.add.text(
      40,
      190,
      enc ? '¡Defensa atravesada!' : '¡Arreglo correcto: la vulnerabilidad se estrella!',
      style(SIZE_BODY + 6, GOOD),
    );
    this.add.text(40, 250, `${enc?.weakness ?? ''}`, style(SIZE_BODY, ACCENT, W - 80));
    this.add.text(40, 300, body, style(SIZE_BODY, TEXT, W - 80));
    if (source)
      this.add.text(
        40,
        520,
        `Fuente: ${source.label} — ${source.url}`,
        style(SIZE_SMALL, MUTED, W - 80),
      );
    this.add.text(W / 2, 620, '[ Enter ]  Continuar', style(SIZE_BODY + 8, ACCENT)).setOrigin(0.5);

    const next = () => {
      const phase = getSession().state.phase;
      this.scene.start(phase === 'done' ? 'result' : 'map');
    };
    // Pequeña espera para no heredar el Enter de la selección.
    this.time.delayedCall(150, () => {
      const onKey = (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && next();
      this.input.keyboard?.on('keydown', onKey);
      this.events.once('shutdown', () => this.input.keyboard?.off('keydown', onKey));
    });
  }
}
