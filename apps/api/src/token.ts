import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { errors } from './errors.js';

export const TokenPayload = z.object({
  sid: z.string().regex(/^[0-9a-f-]{36}$/),
  lvl: z.string().regex(/^[a-z0-9-]{1,40}$/),
  seed: z.number().int().min(0).max(0xffffffff),
  exp: z.number().int().positive(), // ms epoch
});
export type TokenPayload = z.infer<typeof TokenPayload>;

const b64 = (b: Buffer) => b.toString('base64url');
const mac = (secret: Buffer, data: string) => createHmac('sha256', secret).update(data).digest();

/** Token = base64url(payload JSON) "." base64url(HMAC-SHA256). */
export function signToken(payload: TokenPayload, secret: Buffer): string {
  const body = b64(Buffer.from(JSON.stringify(payload)));
  return `${body}.${b64(mac(secret, body))}`;
}

/** Verifica con comparación en tiempo constante. Lanza 401 ante cualquier fallo. */
export function verifyToken(token: string, secret: Buffer): TokenPayload {
  const parts = token.split('.');
  if (parts.length !== 2) throw errors.badSignature();
  const [body, sig] = parts as [string, string];
  const expected = mac(secret, body);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw errors.badSignature();
  }
  try {
    return TokenPayload.parse(JSON.parse(Buffer.from(body, 'base64url').toString('utf8')));
  } catch {
    throw errors.badSignature();
  }
}
