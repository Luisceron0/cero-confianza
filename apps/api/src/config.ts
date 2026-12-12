import { z } from 'zod';

// Configuración solo por entorno, validada al arrancar (falla rápido si falta algo).
const Env = z.object({
  TABLE_NAME: z.string().min(1),
  HMAC_PARAM_NAME: z.string().min(1),
});
export type Config = z.infer<typeof Env>;

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const r = Env.safeParse(env);
  if (!r.success)
    throw new Error(
      `Configuración inválida: ${r.error.issues.map((i) => i.path.join('.')).join(', ')}`,
    );
  return r.data;
}
