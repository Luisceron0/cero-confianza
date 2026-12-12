import { describe, expect, it } from 'vitest';
import { Alias } from './alias.js';

describe('alias', () => {
  it.each(['abc', 'Luis_01', 'a-b-c', 'X'.repeat(16)])('acepta %s', (a) =>
    expect(Alias.safeParse(a).success).toBe(true),
  );
  it.each([
    'ab',
    'X'.repeat(17),
    '<script>',
    'a b c',
    'ñu_ñu',
    'a.b.c',
    'p\nq',
    'mi@x.com',
    'Sh1t_x',
    'S.h.i.t',
    'H1TL3R',
  ])('rechaza %j', (a) => expect(Alias.safeParse(a).success).toBe(false));
});
