import Phaser from 'phaser';
import { choose, currentScore, getSession } from '../session.js';
import { ACCENT, BAD, BG, MUTED, SIZE_BODY, style, TEXT, W } from '../theme.js';
import { apiEnabled, ask } from '../api.js';
import { audioUrlFor } from '../audio.js';
import { feedback } from '../feedback.js';
import { openPanel, type PanelOptions } from '../overlay.js';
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
        feedback(this, 'small', W / 2, 600);
        const prefix = p.kind === 'card' ? 'Pista' : 'Ese arreglo no funciona';
        this.feedback?.setColor(BAD).setText(`${prefix}: ${out.text}`);
        return;
      }
      this.resolve(enc, fix, id, out.text);
    });
  }

  private resolve(
    enc: ReturnType<typeof getSession>['level']['encounters'][number] | undefined,
    fix: ReturnType<typeof getSession>['level']['fixes'][number] | undefined,
    optionId: string,
    explanation: string,
  ) {
    this.list?.destroy();
    this.list = null;
    this.feedback?.destroy();
    // Defensa atravesada = medio; arreglo correcto (la vulnerabilidad se estrella) = grande.
    feedback(this, enc ? 'medium' : 'large', W / 2, 330);
    const s = getSession();
    const audioId = enc
      ? `enc:${s.level.id}:${enc.id}`
      : `fix:${s.level.id}:${fix?.id ?? ''}:${optionId}`;
    const next = () => {
      this.scene.start(getSession().state.phase === 'done' ? 'result' : 'map');
    };
    this.add
      .text(W / 2, 330, 'Resolviendo… (se abre el panel de explicación)', style(SIZE_BODY, MUTED))
      .setOrigin(0.5);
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
          : [{ text: explanation }],
        onClose: next,
      };
      if (source) opts.source = source;
      const token = s.token;
      const nodeId = s.state.nodeId;
      if (token && enc && apiEnabled) opts.ask = (q) => ask(token, nodeId, q);
      if (audioUrl) opts.audioUrl = audioUrl;
      // Si la escena cambió mientras se cargaba el audio, no se abre un panel huérfano.
      if (this.scene.isActive()) openPanel(opts);
    });
  }
}
