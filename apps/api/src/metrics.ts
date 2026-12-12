// Métricas con Embedded Metric Format: una línea JSON en stdout que CloudWatch convierte en métricas.
// Cota de costo: ≤ 10 métricas distintas (uso gratuito de CloudWatch); la dimensión Reason tiene
// pocos valores (ver ApiError.code), no es texto libre.
export interface Emit {
  (line: string): void;
}

export function emitMetric(
  out: Emit,
  name: string,
  value: number,
  unit: 'Count' | 'Milliseconds',
  dims: Record<string, string> = {},
  now: number = Date.now(),
): void {
  out(
    JSON.stringify({
      _aws: {
        Timestamp: now,
        CloudWatchMetrics: [
          {
            Namespace: 'CeroConfianza',
            Dimensions: [Object.keys(dims)],
            Metrics: [{ Name: name, Unit: unit }],
          },
        ],
      },
      ...dims,
      [name]: value,
    }),
  );
}

/** Convierte una respuesta del enrutador en las métricas del dashboard (RF-010). */
export function metricsFor(
  route: string,
  status: number,
  reason: string | undefined,
  ms: number,
  out: Emit,
): void {
  if (route === 'POST /sessions' && status === 200) emitMetric(out, 'SessionsStarted', 1, 'Count');
  if (route === 'POST /scores') {
    if (status === 200) emitMetric(out, 'ScoresAccepted', 1, 'Count');
    else emitMetric(out, 'ScoresRejected', 1, 'Count', { Reason: reason ?? 'unknown' });
  }
  emitMetric(out, 'LatencyMs', ms, 'Milliseconds');
}
