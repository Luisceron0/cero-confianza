import { describe, expect, it } from 'vitest';
import { ApiError } from './errors.js';
import { signToken, verifyToken, type TokenPayload } from './token.js';
import { SECRET } from './test-helpers.js';

const payload: TokenPayload = {
  sid: '00000000-0000-4000-8000-000000000001',
  lvl: 'a05',
  seed: 7,
  exp: 2_000_000_000_000,
};

describe('token HMAC', () => {
  it('ida y vuelta', () => {
    expect(verifyToken(signToken(payload, SECRET), SECRET)).toEqual(payload);
  });
  it('rechaza payload con forma inválida aunque la firma sea correcta', () => {
    const bad = signToken({ ...payload, seed: -1 } as TokenPayload, SECRET);
    expect(() => verifyToken(bad, SECRET)).toThrow(ApiError);
  });
  it('rechaza firma de otra longitud sin lanzar un error distinto', () => {
    const [b] = signToken(payload, SECRET).split('.');
    expect(() => verifyToken(`${b}.AAAA`, SECRET)).toThrowError(/inválida/);
  });
});
