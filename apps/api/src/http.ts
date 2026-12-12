import { ApiError } from './errors.js';

export interface Request {
  method: string;
  path: string;
  /** Cuerpo crudo (texto). Los headers nunca llegan aquí: son input no confiable. */
  body: string | undefined;
}

export interface Response {
  status: number;
  body: unknown;
  /** Motivo de rechazo para métricas/logs (nunca contiene tokens, preguntas ni jugadas). */
  reason?: string;
}

export function reject(e: ApiError, reason: string): Response {
  return {
    status: e.status,
    body: { error: { code: e.code, message: e.message, requestId: '' } },
    reason,
  };
}

/** Ejecuta una ruta y convierte cualquier fallo en la forma única de error, con requestId. */
export async function run(
  route: () => Promise<Response>,
  requestId: string,
  logError?: (e: unknown) => void,
): Promise<Response> {
  let res: Response;
  try {
    res = await route();
  } catch (e) {
    if (e instanceof ApiError) {
      res = reject(e, e.code);
    } else {
      logError?.(e);
      // Nunca se filtran detalles internos al cliente.
      res = {
        status: 500,
        body: { error: { code: 'internal', message: 'Error interno', requestId: '' } },
        reason: 'internal',
      };
    }
  }
  if (res.status >= 400) (res.body as { error: { requestId: string } }).error.requestId = requestId;
  return res;
}
