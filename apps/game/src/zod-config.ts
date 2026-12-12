import { z } from 'zod';

// zod 4 sondea `new Function('')` para su compilador JIT. Con `script-src 'self'` (sin unsafe-eval)
// esa sonda produce una violación de CSP en consola aunque zod luego caiga al modo normal.
// jitless la evita. Este módulo se importa PRIMERO en main.ts, antes de que el núcleo valide niveles.
z.config({ jitless: true });
