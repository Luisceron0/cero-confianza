import { z } from 'zod';

// Lista corta y deliberadamente conservadora; se normaliza (minúsculas, leetspeak, separadores).
const BANNED = [
  'puta',
  'puto',
  'mierda',
  'verga',
  'pendej',
  'cabron',
  'joder',
  'coño',
  'cono',
  'fuck',
  'shit',
  'bitch',
  'nazi',
  'hitler',
  'rape',
  'violad',
];

function normalize(alias: string): string {
  const map: Record<string, string> = {
    '0': 'o',
    '1': 'i',
    '3': 'e',
    '4': 'a',
    '5': 's',
    '7': 't',
    '@': 'a',
    $: 's',
  };
  return alias
    .toLowerCase()
    .replace(/[013457@$]/g, (c) => map[c] ?? c)
    .replace(/[-_]/g, '');
}

export const Alias = z
  .string()
  .regex(/^[A-Za-z0-9_-]{3,16}$/, 'Alias: 3–16 caracteres de [A-Za-z0-9_-]')
  .refine((a) => !BANNED.some((w) => normalize(a).includes(w)), 'Alias no permitido');
