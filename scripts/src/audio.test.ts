import { LEVELS } from '@cero-confianza/core';
import { describe, expect, it } from 'vitest';
import { audioFileName, collectNarrations, plan, ssml, synthesizeMissing } from './audio.ts';

const levels = Object.values(LEVELS);

describe('narración con títulos y pausas (SSML)', () => {
  const all = collectNarrations(levels);
  it('cada narración es SSML bien formado: abre y cierra <speak>, sin texto suelto', () => {
    for (const n of all) {
      expect(n.text.startsWith('<speak>') && n.text.endsWith('</speak>'), n.id).toBe(true);
      expect(n.text.length, n.id).toBeLessThan(3000); // límite de Polly por solicitud
      const tags = n.text.match(/<(\/?)(speak|p|s)>/g) ?? [];
      const stack: string[] = [];
      for (const t of tags) {
        const name = t.replace(/[<>/]/g, '');
        if (t.startsWith('</')) expect(stack.pop(), n.id).toBe(name);
        else stack.push(name);
      }
      expect(stack, n.id).toHaveLength(0);
    }
  });
  it('el encuentro dice su título y el nombre de cada sección antes de leerla', () => {
    const n = all.find((x) => x.id.startsWith('enc:'))!;
    for (const part of [
      'Defensa atravesada:',
      'Debilidad.',
      'Por qué falló.',
      'Cómo debe funcionar.',
    ])
      expect(n.text, part).toContain(part);
    expect(n.text.indexOf('Debilidad.')).toBeLessThan(n.text.indexOf('Por qué falló.'));
    expect(n.text).toContain('<break');
  });
  it('el arreglo correcto anuncia qué hace, por qué funciona y cuándo aplica', () => {
    const n = all.find((x) => x.text.includes('Arreglo correcto'))!;
    for (const part of ['Qué hace.', 'Por qué funciona.', 'Cuándo aplica y sus límites.'])
      expect(n.text, part).toContain(part);
  });
  it('escapa los caracteres especiales del texto', () => {
    const s = ssml('A & B', [['x', 'si a < b y "c"']]);
    expect(s).toContain('A &amp; B');
    expect(s).toContain('a &lt; b y &quot;c&quot;');
  });
  it('cada frase queda en su propio <s>', () => {
    expect(ssml('T', [['L', 'Uno. Dos, tres. ¿Cuatro?']])).toContain('<s>Uno.</s>');
    expect(ssml('T', [['L', 'Uno. Dos, tres. ¿Cuatro?']])).toContain('<s>Dos, tres.</s>');
  });
});

describe('audio (Polly)', () => {
  it('el nombre de archivo depende del texto y de la voz, y es estable', () => {
    expect(audioFileName('hola', 'Mia')).toBe(audioFileName('hola', 'Mia'));
    expect(audioFileName('hola', 'Mia')).not.toBe(audioFileName('hola!', 'Mia'));
    expect(audioFileName('hola', 'Mia')).not.toBe(audioFileName('hola', 'Andres'));
    expect(audioFileName('hola', 'Mia')).toMatch(/^[0-9a-f]{24}\.mp3$/);
  });

  it('colecta un texto por encuentro y por opción de arreglo, con ids únicos', () => {
    const n = collectNarrations(levels);
    const expected = levels.reduce(
      (a, l) => a + l.encounters.length + l.fixes.reduce((b, f) => b + f.options.length, 0),
      0,
    );
    expect(n).toHaveLength(expected);
    expect(new Set(n.map((x) => x.id)).size).toBe(n.length);
  });

  it('idempotente: la segunda ejecución no sintetiza nada', async () => {
    const disk = new Map<string, Uint8Array>();
    const calls: string[] = [];
    const run = async () => {
      const p = plan(collectNarrations(levels), 'Mia', (f) => disk.has(f));
      return synthesizeMissing(
        p,
        async (t) => {
          calls.push(t);
          return new Uint8Array([1, 2, 3]);
        },
        (f, d) => disk.set(f, d),
      );
    };
    const first = await run();
    expect(first).toBeGreaterThan(0);
    expect(await run()).toBe(0);
    expect(calls).toHaveLength(first);
  });

  it('un texto que cambia solo resintetiza ese texto', async () => {
    const base = collectNarrations(levels);
    const have = new Set(plan(base, 'Mia', () => false).missing.map((m) => m.file));
    const edited = base.map((n, i) => (i === 0 ? { ...n, text: `${n.text} (editado)` } : n));
    const p = plan(edited, 'Mia', (f) => have.has(f));
    expect(p.missing).toHaveLength(1);
  });

  it('textos repetidos comparten archivo y no se sintetizan dos veces', () => {
    const p = plan(
      [
        { id: 'a', text: 'igual' },
        { id: 'b', text: 'igual' },
      ],
      'Mia',
      () => false,
    );
    expect(p.missing).toHaveLength(1);
    expect(p.manifest['a']).toBe(p.manifest['b']);
  });
});
