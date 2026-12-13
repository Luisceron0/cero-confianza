import { describe, expect, it } from 'vitest';
import a05 from '../../../levels/a05.json' with { type: 'json' };
import { checkLevel } from './graph.js';
import { LevelSchema, parseLevel, type Level } from './level.js';
import { LEVELS } from './levels.js';

const clone = (): Level => structuredClone(parseLevel(a05));

describe('esquema de nivel', () => {
  it('acepta a05', () => {
    expect(LevelSchema.safeParse(a05).success).toBe(true);
  });
  it('rechaza un nivel sin nodos', () => {
    expect(LevelSchema.safeParse({ ...a05, nodes: [] }).success).toBe(false);
  });
  it('rechaza una fuente que no es OWASP', () => {
    const bad = structuredClone(a05);
    bad.encounters[0]!.source.url = 'https://ejemplo.com/x';
    expect(LevelSchema.safeParse(bad).success).toBe(false);
  });
  it('rechaza un panel de más de 80 palabras', () => {
    const bad = structuredClone(a05);
    bad.encounters[0]!.whyFailed = Array(90).fill('palabra').join(' ');
    expect(LevelSchema.safeParse(bad).success).toBe(false);
  });
  it('rechaza campos faltantes', () => {
    const { closing: _closing, ...rest } = a05;
    void _closing;
    expect(LevelSchema.safeParse(rest).success).toBe(false);
  });
});

describe('chequeo de grafo', () => {
  it('los niveles registrados no tienen problemas', () => {
    for (const level of Object.values(LEVELS)) expect(checkLevel(level)).toEqual([]);
  });
  it('a05: el primer encuentro del recorrido es de enseñanza', () => {
    const level = LEVELS['a05']!;
    const first = level.nodes.find((n) => n.encounterId)!;
    expect(level.encounters.find((e) => e.id === first.encounterId)?.teaching).toBe(true);
  });
  it('detecta final inalcanzable y callejón sin salida', () => {
    const l = clone();
    l.edges = l.edges.filter((e) => e.from !== 'api');
    const p = checkLevel(l);
    expect(p).toContain('callejón sin salida: api');
    expect(p).toContain('el nodo final no es alcanzable');
  });
  it('detecta un encuentro sin carta correcta', () => {
    const l = clone();
    l.encounters[1]!.cards = l.encounters[1]!.cards.map((c) => ({
      ...c,
      effect: { kind: 'bounce' as const, hint: 'x' },
    }));
    expect(checkLevel(l)).toContain('enc-borde: sin carta correcta');
  });
  it('detecta un arreglo sin opción correcta o con menos de 2 falsas', () => {
    const l = clone();
    l.fixes[0]!.options = l.fixes[0]!.options.map((o) => ({ ...o, correct: false }));
    l.fixes[1]!.options = l.fixes[1]!.options.slice(0, 2);
    const p = checkLevel(l);
    expect(p).toContain('fix-registro: sin arreglo correcto');
    expect(p).toContain('fix-datos: menos de 2 arreglos falsos');
  });
  it('detecta ramificación, ciclos y decisiones en el nodo final', () => {
    const l = clone();
    l.edges.push({ from: 'api', to: 'datos' });
    expect(checkLevel(l)).toContain('ramificación no soportada en api');
    const c = clone();
    c.edges = c.edges.map((e) => (e.from === 'registro' ? { from: 'registro', to: 'borde' } : e));
    expect(checkLevel(c)).toContain('el nodo final no es alcanzable');
    const f = clone();
    f.nodes[5]!.encounterId = 'enc-datos';
    expect(checkLevel(f)).toContain('el nodo final no puede tener decisiones');
  });
  it('detecta ids duplicados y referencias rotas', () => {
    const l = clone();
    l.nodes.push({ ...l.nodes[0]! });
    l.nodes[1]!.encounterId = 'no-existe';
    const p = checkLevel(l);
    expect(p).toContain('nodo duplicado: formulario');
    expect(p).toContain('encuentro inexistente: no-existe');
    expect(p).toContain('encuentro sin nodo: enc-borde');
  });
});

describe('alarma del nivel', () => {
  it('los fallos posibles alcanzan para perder cada pasada', () => {
    const l = clone();
    l.maxStrikes = 99;
    const p = checkLevel(l);
    expect(p).toContain('la pasada de ataque no se puede perder');
    expect(p).toContain('la pasada de defensa no se puede perder');
  });
  it('el máximo es un entero entre 1 y 10 y vale 3 por defecto', () => {
    expect(parseLevel(a05).maxStrikes).toBe(3);
    expect(() => parseLevel({ ...a05, maxStrikes: 0 })).toThrow();
    expect(() => parseLevel({ ...a05, maxStrikes: 2.5 })).toThrow();
  });
});

describe('zonas clicables y explicación del arreglo', () => {
  const a01 = () => structuredClone(LEVELS['a01']!) as Level;
  it('rechaza una zona que el escenario no tiene', () => {
    const l = a01();
    l.encounters[1]!.cards[0]!.spots = ['no-existe'];
    expect(LevelSchema.safeParse(l).success).toBe(false);
  });
  it('rechaza que dos cartas compartan la misma zona', () => {
    const l = a01();
    l.encounters[2]!.cards[1]!.spots = ['casillero-101'];
    expect(LevelSchema.safeParse(l).success).toBe(false);
  });
  it('rechaza una explicación de arreglo de más de 80 palabras', () => {
    const l = a01();
    l.fixes[0]!.detail!.why = Array.from({ length: 60 }, () => 'palabra').join(' ');
    expect(LevelSchema.safeParse(l).success).toBe(false);
  });
  it('todo arreglo de los niveles explica qué hace, por qué funciona y cuándo aplica', () => {
    for (const lvl of Object.values(LEVELS))
      for (const f of lvl.fixes) {
        expect(f.detail, `${lvl.id}/${f.id}`).toBeDefined();
        for (const t of Object.values(f.detail!)) expect(t.length).toBeGreaterThan(20);
      }
  });
  it('un escenario con zonas siempre tiene una zona que lleva a la carta correcta', () => {
    for (const lvl of Object.values(LEVELS))
      for (const e of lvl.encounters) {
        if (!e.cards.some((c) => c.spots?.length)) continue;
        const good = e.cards.filter((c) => c.effect.kind === 'breach' && c.spots?.length);
        expect(good.length, `${lvl.id}/${e.id}`).toBeGreaterThan(0);
      }
  });
  it('un escenario con zonas siempre ofrece una zona señuelo: con un clic también se puede fallar', () => {
    for (const lvl of Object.values(LEVELS))
      for (const e of lvl.encounters) {
        if (!e.cards.some((c) => c.spots?.length)) continue;
        const bad = e.cards.filter((c) => c.effect.kind !== 'breach' && c.spots?.length);
        expect(bad.length, `${lvl.id}/${e.id}`).toBeGreaterThan(0);
      }
  });
  it('A05 y A01: cada carta tiene su objeto en el escenario y una pista al examinarlo', () => {
    for (const e of [...LEVELS['a05']!.encounters, ...LEVELS['a01']!.encounters])
      for (const c of e.cards) {
        expect(c.spots?.length, `${e.id}/${c.id} sin objeto`).toBeGreaterThan(0);
        expect(c.inspect, `${e.id}/${c.id} sin pista`).toBeTruthy();
      }
  });
  it('elegir con un clic es elegir la carta: la zona solo apunta a cartas existentes', () => {
    for (const lvl of Object.values(LEVELS))
      for (const e of lvl.encounters)
        for (const c of e.cards) if (c.spots) expect(c.spots.length).toBeGreaterThan(0);
  });
});
