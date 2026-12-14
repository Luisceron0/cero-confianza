import { z } from 'zod';

const ID = z.string().regex(/^[a-z0-9-]{1,40}$/);
const SHORT = z.string().min(1).max(240);

const OFFICIAL_HOSTS = ['https://owasp.org/', 'https://cheatsheetseries.owasp.org/'];
const Source = z.object({
  label: SHORT,
  url: z.url().refine((u) => OFFICIAL_HOSTS.some((h) => u.startsWith(h)), {
    message: 'La fuente debe ser OWASP Top 10:2025 o la Cheat Sheet Series',
  }),
});

// Una carta es un dato; un único intérprete (applyEffect en engine.ts) decide qué hace.
const Effect = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('breach') }),
  z.object({ kind: z.literal('bounce'), hint: SHORT }),
]);

// Presentación como datos: el nivel dice QUÉ se ve; el juego tiene un único intérprete visual.
// No influye en reglas, puntaje ni rejuego.
export const BREACH_MOTIONS = [
  'around',
  'disguise',
  'through',
  'ride',
  'merge',
  'swap',
  'grab',
] as const;
export const BOUNCE_MOTIONS = ['front', 'wait', 'repeat', 'shrink', 'home'] as const;
export const STAGE_IDS = [
  'formulario',
  'lista',
  'limpieza',
  'registro',
  'consulta',
  'login',
  'cortina',
  'casilleros',
  'torniquete',
  'archivo',
  'estante',
  'cinta',
  'revision',
  'maquina',
  'llave',
  'panel',
  'consola',
  'cartel',
  'bodega',
  'candado',
] as const;
/**
 * Zonas del escenario donde se puede hacer clic para elegir una carta (aventura gráfica). Es
 * presentación: elegir con un clic es exactamente elegir la carta, así que las reglas, el puntaje
 * y el rejuego no cambian. Los escenarios que no figuran aquí solo se juegan con tarjetas.
 */
export const STAGE_SPOTS = {
  login: ['puesto', 'barrera', 'teclado'],
  cortina: ['cortina', 'ventanilla', 'telefono', 'reloj'],
  casilleros: ['casillero-101', 'casillero-102', 'casillero-103', 'sin-casillero'],
  archivo: ['cajon-propio', 'cajon-vacio', 'cajon-ajeno'],
  torniquete: ['barrera', 'pantalla', 'ranura'],
  formulario: ['formulario', 'puerta', 'administrador'],
  registro: ['libro', 'sobre', 'archivador', 'tijeras'],
  consulta: ['hueco', 'bloques', 'repetir'],
  estante: ['caja-legitima', 'caja-parecida', 'telefono'],
  cinta: ['entrada', 'cinta', 'lupa'],
  revision: ['silla', 'mesa', 'letrero'],
  maquina: ['tolva', 'botones', 'buzon'],
  llave: ['llave', 'interruptor', 'papeles'],
  lista: ['cartel', 'disfraz', 'waf'],
  limpieza: ['cepillos', 'rendija', 'bandeja'],
  panel: ['pegatina', 'pantalla', 'teclado'],
  consola: ['consola', 'puerto', 'aplicacion'],
  cartel: ['error', 'registros', 'peticion'],
  bodega: ['puerta-abierta', 'sello', 'llavero'],
  candado: ['ruedas', 'cadena', 'ranura'],
} as const satisfies Partial<Record<(typeof STAGE_IDS)[number], readonly string[]>>;
export const AVATARS = ['dato', 'peticion', 'paquete'] as const;
export type Motion = (typeof BREACH_MOTIONS)[number] | (typeof BOUNCE_MOTIONS)[number];
export type StageId = (typeof STAGE_IDS)[number];
export type Avatar = (typeof AVATARS)[number];

const Card = z
  .object({
    id: ID,
    label: SHORT,
    effect: Effect,
    motion: z.enum([...BREACH_MOTIONS, ...BOUNCE_MOTIONS]),
    /** Objetos del escenario que, al pulsarlos, eligen esta carta. */
    spots: z.array(ID).max(3).optional(),
    /** Pista al examinar el objeto (clic): describe, no revela la respuesta. Sin ella, el clic elige directo. */
    inspect: z.string().min(1).max(140).optional(),
  })
  .refine(
    (c) =>
      (c.effect.kind === 'breach' ? BREACH_MOTIONS : BOUNCE_MOTIONS).some((m) => m === c.motion),
    { message: 'El movimiento no corresponde al efecto de la carta' },
  );

const MAX_PANEL_WORDS = 80;
const countWords = (...parts: string[]) => parts.join(' ').trim().split(/\s+/).length;

const Encounter = z
  .object({
    id: ID,
    defenseName: SHORT,
    /** Objeto que representa la defensa en el escenario. */
    stage: z.enum(STAGE_IDS),
    weakness: SHORT,
    whyFailed: z.string().min(1).max(400),
    howItWorks: z.string().min(1).max(400),
    source: Source,
    /** Encuentro de enseñanza: muestra la mecánica sin puntuar ni restar. */
    teaching: z.boolean().default(false),
    cards: z.array(Card).min(3).max(4),
  })
  .refine((e) => countWords(e.weakness, e.whyFailed, e.howItWorks) <= MAX_PANEL_WORDS, {
    message: `El panel supera ${MAX_PANEL_WORDS} palabras`,
  })
  .superRefine((e, ctx) => {
    const allowed: readonly string[] =
      (STAGE_SPOTS as Record<string, readonly string[]>)[e.stage] ?? [];
    const seen = new Set<string>();
    for (const spot of e.cards.flatMap((c) => c.spots ?? [])) {
      if (!allowed.includes(spot))
        ctx.addIssue({
          code: 'custom',
          message: `${e.id}: la zona ${spot} no existe en ${e.stage}`,
        });
      if (seen.has(spot))
        ctx.addIssue({ code: 'custom', message: `${e.id}: la zona ${spot} elige dos cartas` });
      seen.add(spot);
    }
  });

const FixOption = z.object({ id: ID, label: SHORT, correct: z.boolean(), explanation: SHORT });
/** Por qué el arreglo correcto funciona y hasta dónde llega; el panel completo cabe en 80 palabras. */
const FixDetail = z.object({
  what: z.string().min(1).max(300),
  why: z.string().min(1).max(300),
  when: z.string().min(1).max(300),
});
const Fix = z
  .object({
    id: ID,
    source: Source,
    detail: FixDetail.optional(),
    options: z.array(FixOption).min(3).max(4),
  })
  .refine(
    (f) => !f.detail || countWords(f.detail.what, f.detail.why, f.detail.when) <= MAX_PANEL_WORDS,
    {
      message: `El panel del arreglo supera ${MAX_PANEL_WORDS} palabras`,
    },
  );

const Node = z.object({
  id: ID,
  name: SHORT,
  encounterId: ID.optional(),
  fixId: ID.optional(),
});

export const LevelSchema = z.object({
  id: ID,
  owaspCategory: SHORT,
  title: SHORT,
  playerIs: SHORT,
  avatar: z.enum(AVATARS),
  closing: SHORT,
  /** Fallos que se toleran en cada pasada antes de perder (la alarma de la partida). */
  maxStrikes: z.number().int().min(1).max(10).default(3),
  startNodeId: ID,
  finalNodeId: ID,
  nodes: z.array(Node).min(2),
  edges: z.array(z.object({ from: ID, to: ID })).min(1),
  encounters: z.array(Encounter).min(1),
  fixes: z.array(Fix),
});

export type Level = z.infer<typeof LevelSchema>;
export type LevelNode = z.infer<typeof Node>;
export type Encounter = z.infer<typeof Encounter>;
export type Fix = z.infer<typeof Fix>;
export type FixDetail = z.infer<typeof FixDetail>;
export type Card = z.infer<typeof Card>;
export type CardEffect = z.infer<typeof Effect>;

export function parseLevel(data: unknown): Level {
  return LevelSchema.parse(data);
}
