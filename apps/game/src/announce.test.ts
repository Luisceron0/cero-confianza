import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { announce, speak } from './announce.js';

describe('speak', () => {
  it('une fragmentos y convierte saltos de línea en pausas', () => {
    expect(speak('A05:2025 Inyección\nLa comilla', '', 'Fin.')).toBe(
      'A05:2025 Inyección. La comilla. Fin.',
    );
  });

  it('no duplica la puntuación que ya existe', () => {
    expect(speak('Práctica.\n¿Cómo cruzas?', 'Opción 1 de 3.')).toBe(
      'Práctica. ¿Cómo cruzas? Opción 1 de 3.',
    );
  });
});

describe('announce', () => {
  const region = { textContent: 'viejo' };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: (id: string) => (id === 'sr-status' ? region : null),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('vacía la región y escribe el texto después, solo como texto', () => {
    announce('<b>hola</b>');
    expect(region.textContent).toBe('');
    vi.advanceTimersByTime(100);
    expect(region.textContent).toBe('<b>hola</b>');
  });

  it('un anuncio nuevo cancela el pendiente', () => {
    announce('uno');
    announce('dos');
    vi.advanceTimersByTime(100);
    expect(region.textContent).toBe('dos');
  });

  it('sin región en la página no falla', () => {
    vi.stubGlobal('document', { getElementById: () => null });
    expect(() => announce('x')).not.toThrow();
  });
});
