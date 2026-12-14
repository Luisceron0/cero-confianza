import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// BASE se lee al importar el módulo: se fija el entorno antes de cargarlo.
async function load() {
  vi.stubEnv('VITE_API_URL', 'https://api.test');
  vi.resetModules();
  return import('./api.js');
}
const reply = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('cliente del API ante respuestas no confiables', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('recorta alias gigantes y solo conserva 20 entradas', async () => {
    const { leaderboard } = await load();
    const rows = Array.from({ length: 100 }, (_, i) => ({ alias: 'A'.repeat(50_000), score: i }));
    vi.mocked(fetch).mockReturnValue(reply(rows));
    const top = await leaderboard('a05');
    expect(top).toHaveLength(20);
    expect(top?.every((r) => r.alias.length === 16)).toBe(true);
  });

  it('descarta entradas con tipos erróneos', async () => {
    const { leaderboard } = await load();
    vi.mocked(fetch).mockReturnValue(
      reply([{ alias: 1, score: 'x' }, null, 5, { alias: 'ok', score: 3 }]),
    );
    expect(await leaderboard('a05')).toEqual([{ alias: 'ok', score: 3 }]);
  });

  it('limita la respuesta del tutor y exige la forma completa', async () => {
    const { ask } = await load();
    const source = { label: 'OWASP', url: 'https://owasp.org/Top10/2025/' };
    vi.mocked(fetch).mockReturnValueOnce(
      reply({ answer: 'z'.repeat(2_000_000), blocked: false, source }),
    );
    expect((await ask('t', 'registro', 'hola'))?.answer).toHaveLength(2000);
    vi.mocked(fetch).mockReturnValueOnce(reply({ answer: 5, blocked: 'no', source: null }));
    expect(await ask('t', 'registro', 'hola')).toBeNull();
  });

  it('despierta la API al abrir sin lanzar errores si falla', async () => {
    const { warmUp } = await load();
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(() => warmUp()).not.toThrow();
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toMatch(/\/leaderboard\/a05$/);
  });

  it('la sesión tiene su propio tiempo de espera, más corto que el resto', async () => {
    const { createSession } = await load();
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    vi.mocked(fetch).mockReturnValue(reply({ seed: 1, token: 'x' }));
    await createSession('a05');
    expect(timeout).toHaveBeenCalledWith(3500);
  });

  it.each([
    ['500', () => reply({}, 500)],
    ['JSON roto', () => Promise.resolve(new Response('{{{', { status: 200 }))],
    ['seed como texto', () => reply({ seed: '1', token: 'x' })],
    ['sin red', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('sin sesión válida (%s) devuelve null y el juego sigue en modo local', async (_n, make) => {
    const { createSession } = await load();
    vi.mocked(fetch).mockImplementation(make);
    expect(await createSession('a05')).toBeNull();
  });
});

describe('mensajes de envío del puntaje', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const submit = async (status: number, body: unknown = {}) => {
    const { submitScore } = await load();
    vi.mocked(fetch).mockReturnValue(reply(body, status));
    const r = await submitScore('t', 'Luis_01', []);
    return r.ok ? '' : r.message;
  };

  it('429 y 5xx explican que se puede reintentar', async () => {
    expect(await submit(429, { message: 'Too Many Requests' })).toMatch(/muchos envíos/);
    expect(await submit(500)).toMatch(/Inténtalo de nuevo/);
    expect(await submit(503)).toMatch(/Inténtalo de nuevo/);
  });

  it('los códigos conocidos conservan su mensaje', async () => {
    expect(await submit(409, { error: { code: 'session_unavailable' } })).toMatch(/ya se envió/);
    expect(await submit(401, { error: { code: 'bad_signature' } })).toMatch(/no es válida/);
  });
});
