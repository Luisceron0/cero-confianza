import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';
import { emitMetric, metricsFor } from './metrics.js';

describe('config', () => {
  it('falla rápido si falta una variable', () => {
    expect(() => loadConfig({ TABLE_NAME: 't' })).toThrowError(/HMAC_PARAM_NAME/);
    expect(loadConfig({ TABLE_NAME: 't', HMAC_PARAM_NAME: '/x' })).toEqual({
      TABLE_NAME: 't',
      HMAC_PARAM_NAME: '/x',
    });
  });
});

describe('métricas EMF', () => {
  it('línea EMF válida con dimensión', () => {
    const lines: string[] = [];
    emitMetric((l) => lines.push(l), 'ScoresRejected', 1, 'Count', { Reason: 'session_reused' }, 5);
    const o = JSON.parse(lines[0]!);
    expect(o._aws.CloudWatchMetrics[0]).toMatchObject({
      Namespace: 'CeroConfianza',
      Dimensions: [['Reason']],
    });
    expect(o.Reason).toBe('session_reused');
    expect(o.ScoresRejected).toBe(1);
  });
  it('mapea respuestas a métricas del dashboard', () => {
    const lines: string[] = [];
    const out = (l: string) => lines.push(l);
    metricsFor('POST /sessions', 200, undefined, 5, out);
    metricsFor('POST /scores', 200, undefined, 5, out);
    metricsFor('POST /scores', 409, 'session_reused', 5, out);
    metricsFor('POST /scores', 400, undefined, 5, out);
    const names = lines.flatMap((l) => Object.keys(JSON.parse(l)).filter((k) => /^[A-Z]/.test(k)));
    expect(names).toEqual(
      expect.arrayContaining(['SessionsStarted', 'ScoresAccepted', 'ScoresRejected', 'LatencyMs']),
    );
    expect(lines.some((l) => JSON.parse(l).Reason === 'unknown')).toBe(true);
  });
});
