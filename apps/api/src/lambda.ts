import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { loadConfig } from './config.js';
import { DynamoStore } from './dynamo-store.js';
import { handle, realDeps, MAX_BODY_BYTES, type Deps } from './handlers.js';
import { metricsFor } from './metrics.js';

// Se inicializa una vez por contenedor (arranque en frío): config validada y clave leída de SSM.
let deps: Promise<Deps> | undefined;

function init(): Promise<Deps> {
  const cfg = loadConfig();
  return (async () => {
    const ssm = new SSMClient({});
    const p = await ssm.send(
      new GetParameterCommand({ Name: cfg.HMAC_PARAM_NAME, WithDecryption: true }),
    );
    const secret = p.Parameter?.Value;
    if (!secret) throw new Error('Clave HMAC no disponible');
    const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
    return {
      ...realDeps(new DynamoStore(db, cfg.TABLE_NAME), Buffer.from(secret, 'utf8')),
      logError: (e) =>
        console.error(JSON.stringify({ error: e instanceof Error ? e.name : 'unknown' })),
    };
  })();
}

/**
 * Adaptador delgado. Del evento solo se usan método, ruta y cuerpo: los headers son input no
 * confiable y no entran a consultas, rutas, comandos ni plantillas.
 */
export async function handler(
  event: APIGatewayProxyEventV2,
): Promise<APIGatewayProxyStructuredResultV2> {
  const started = Date.now();
  const requestId = event.requestContext.requestId;
  const method = event.requestContext.http.method;
  const path = event.rawPath;
  try {
    deps ??= init();
    const raw =
      event.body === undefined
        ? undefined
        : event.isBase64Encoded
          ? Buffer.from(event.body, 'base64').toString('utf8')
          : event.body;
    // Corte temprano por tamaño antes de parsear nada.
    const tooBig = raw !== undefined && Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES;
    const res = tooBig
      ? {
          status: 413,
          body: {
            error: { code: 'payload_too_large', message: 'Cuerpo demasiado grande', requestId },
          },
          reason: 'payload_too_large',
        }
      : await handle({ method, path, body: raw }, await deps, requestId);
    const route = path.startsWith('/leaderboard/') ? 'GET /leaderboard' : `${method} ${path}`;
    // Log estructurado: sin token, sin alias, sin jugadas.
    console.log(JSON.stringify({ requestId, route, status: res.status, reason: res.reason }));
    metricsFor(route, res.status, res.reason, Date.now() - started, console.log);
    return {
      statusCode: res.status,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(res.body),
    };
  } catch (e) {
    deps = undefined; // reintenta la inicialización en la siguiente invocación
    console.error(JSON.stringify({ requestId, error: e instanceof Error ? e.name : 'unknown' }));
    return {
      statusCode: 500,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: { code: 'internal', message: 'Error interno', requestId } }),
    };
  }
}
