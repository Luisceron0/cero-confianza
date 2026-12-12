import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { z } from 'zod';
import { handleAsk, type Tutor } from './ask.js';
import { BedrockTutor } from './bedrock-tutor.js';
import { DynamoStore } from './dynamo-store.js';
import { MAX_BODY_BYTES, realDeps, type Deps } from './handlers.js';
import { emitMetric } from './metrics.js';

const Env = z.object({
  TABLE_NAME: z.string().min(1),
  HMAC_PARAM_NAME: z.string().min(1),
  MODEL_ID: z.string().min(1),
  GUARDRAIL_ID: z.string().min(1),
  GUARDRAIL_VERSION: z.string().min(1),
});

let ready: Promise<{ deps: Deps; tutor: Tutor }> | undefined;

function init() {
  const cfg = Env.parse(process.env); // falla rápido si falta algo
  return (async () => {
    const ssm = new SSMClient({});
    const p = await ssm.send(
      new GetParameterCommand({ Name: cfg.HMAC_PARAM_NAME, WithDecryption: true }),
    );
    if (!p.Parameter?.Value) throw new Error('Clave HMAC no disponible');
    const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
    const deps: Deps = {
      ...realDeps(new DynamoStore(db, cfg.TABLE_NAME), Buffer.from(p.Parameter.Value, 'utf8')),
      logError: (e) =>
        console.error(JSON.stringify({ error: e instanceof Error ? e.name : 'unknown' })),
    };
    const tutor = new BedrockTutor(new BedrockRuntimeClient({}), {
      modelId: cfg.MODEL_ID,
      guardrailId: cfg.GUARDRAIL_ID,
      guardrailVersion: cfg.GUARDRAIL_VERSION,
    });
    return { deps, tutor };
  })();
}

/** Solo método, ruta y cuerpo: los headers no se usan. La pregunta nunca se registra en logs. */
export async function handler(
  event: APIGatewayProxyEventV2,
): Promise<APIGatewayProxyStructuredResultV2> {
  const started = Date.now();
  const requestId = event.requestContext.requestId;
  try {
    ready ??= init();
    const { deps, tutor } = await ready;
    const raw =
      event.body === undefined
        ? undefined
        : event.isBase64Encoded
          ? Buffer.from(event.body, 'base64').toString('utf8')
          : event.body;
    const tooBig = raw !== undefined && Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES;
    const res = tooBig
      ? {
          status: 413,
          body: {
            error: { code: 'payload_too_large', message: 'Cuerpo demasiado grande', requestId },
          },
          reason: 'payload_too_large',
        }
      : await handleAsk(
          { method: event.requestContext.http.method, path: event.rawPath, body: raw },
          deps,
          tutor,
          requestId,
        );
    console.log(
      JSON.stringify({ requestId, route: 'POST /ask', status: res.status, reason: res.reason }),
    );
    if (res.status === 200) emitMetric(console.log, 'AskQuestions', 1, 'Count');
    if (res.reason === 'guardrail_blocked') emitMetric(console.log, 'AskBlocked', 1, 'Count');
    emitMetric(console.log, 'AskLatencyMs', Date.now() - started, 'Milliseconds');
    return {
      statusCode: res.status,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(res.body),
    };
  } catch (e) {
    ready = undefined;
    console.error(JSON.stringify({ requestId, error: e instanceof Error ? e.name : 'unknown' }));
    return {
      statusCode: 500,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: { code: 'internal', message: 'Error interno', requestId } }),
    };
  }
}
