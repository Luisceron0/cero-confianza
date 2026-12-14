// Genera los MP3 de los paneles con Amazon Polly (voz es-MX) en apps/game/public/audio/.
// Uso: npm run audio -w @cero-confianza/scripts -- [--dry-run] [--levels a05,a01]
// Credenciales: las del rol de build (solo polly:SynthesizeSpeech). No escribe en S3.
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly';
import { LEVELS } from '@cero-confianza/core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectNarrations, plan, synthesizeMissing } from './audio.ts';

const VOICE = process.env['POLLY_VOICE'] ?? 'Mia'; // es-MX (verificado con `aws polly describe-voices`)
// En esta cuenta `describe-voices --engine neural` devuelve 0 voces: solo está el motor estándar (ADR-016).
const ENGINE = process.env['POLLY_ENGINE'] === 'neural' ? 'neural' : 'standard';
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const levelsArg = args[args.indexOf('--levels') + 1];
const wanted = args.includes('--levels') && levelsArg ? levelsArg.split(',') : Object.keys(LEVELS);

const outDir = fileURLToPath(new URL('../../apps/game/public/audio/', import.meta.url));
mkdirSync(outDir, { recursive: true });

const levels = wanted.map((id) => {
  const l = Object.hasOwn(LEVELS, id) ? LEVELS[id] : undefined;
  if (!l) throw new Error(`nivel desconocido: ${id}`);
  return l;
});
const p = plan(collectNarrations(levels), VOICE, (f) => existsSync(join(outDir, f)));
console.log(
  `${Object.keys(p.manifest).length} textos, ${p.missing.length} por sintetizar (voz ${VOICE}), ${p.missing.reduce((a, m) => a + m.text.length, 0)} caracteres`,
);

if (!dryRun) {
  const polly = new PollyClient({ region: 'us-east-2' });
  const n = await synthesizeMissing(
    p,
    async (text) => {
      const out = await polly.send(
        new SynthesizeSpeechCommand({
          Engine: ENGINE,
          LanguageCode: 'es-MX',
          VoiceId: VOICE as never,
          OutputFormat: 'mp3',
          Text: text,
          TextType: text.startsWith('<speak>') ? 'ssml' : 'text',
        }),
      );
      if (!out.AudioStream) throw new Error('Polly no devolvió audio');
      return out.AudioStream.transformToByteArray();
    },
    (file, data) => writeFileSync(join(outDir, file), data),
  );
  console.log(`sintetizados: ${n}`);
}
// El manifiesto solo se escribe tras sintetizar: nunca apunta a MP3 inexistentes.
if (!dryRun)
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(p.manifest, null, 2)}\n`);
