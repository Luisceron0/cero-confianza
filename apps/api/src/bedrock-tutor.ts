import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { TutorUnavailableError, type Tutor, type TutorReply } from './ask.js';

type Sender = Pick<BedrockRuntimeClient, 'send'>;

/**
 * Tutor con Amazon Nova Lite (Converse) y Guardrails obligatorio en CADA llamada.
 * Sin herramientas (no hay toolConfig), sin historial, sin secretos en el prompt.
 */
export class BedrockTutor implements Tutor {
  constructor(
    private readonly client: Sender,
    private readonly cfg: { modelId: string; guardrailId: string; guardrailVersion: string },
  ) {}

  async answer(input: { system: string; context: string; question: string }): Promise<TutorReply> {
    try {
      const out = await this.client.send(
        new ConverseCommand({
          modelId: this.cfg.modelId,
          system: [{ text: input.system }],
          messages: [
            {
              role: 'user',
              content: [
                // El contexto curado no se evalúa; la pregunta del jugador va marcada como guardContent
                // para que Guardrails (incluido el filtro de ataques de prompt) la inspeccione.
                { text: `CONTEXTO:\n${input.context}\n\nPREGUNTA DEL JUGADOR:` },
                { guardContent: { text: { text: input.question } } },
              ],
            },
          ],
          inferenceConfig: { maxTokens: 300, temperature: 0.2 },
          guardrailConfig: {
            guardrailIdentifier: this.cfg.guardrailId,
            guardrailVersion: this.cfg.guardrailVersion,
          },
        }),
      );
      const text = (out.output?.message?.content ?? [])
        .map((c) => c.text ?? '')
        .join('')
        .trim();
      return { text, blocked: out.stopReason === 'guardrail_intervened' };
    } catch (e) {
      throw new TutorUnavailableError(e instanceof Error ? e.name : 'unknown');
    }
  }
}
