import a01 from '../../../levels/a01.json' with { type: 'json' };
import a02 from '../../../levels/a02.json' with { type: 'json' };
import a03 from '../../../levels/a03.json' with { type: 'json' };
import a05 from '../../../levels/a05.json' with { type: 'json' };
import a07 from '../../../levels/a07.json' with { type: 'json' };
import { parseLevel, type Level } from './level.js';

// Registro de niveles validados al cargar el módulo: un JSON inválido rompe el arranque, no la partida.
// Agregar un nivel = agregar su JSON aquí; el motor no tiene lógica específica de nivel.
const all = [parseLevel(a05), parseLevel(a01), parseLevel(a03), parseLevel(a02), parseLevel(a07)];

export const LEVELS: Readonly<Record<string, Level>> = Object.fromEntries(
  all.map((l) => [l.id, l]),
);
