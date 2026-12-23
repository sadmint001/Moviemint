import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SignedPayload, SourceKind } from './types.js';

function base64url(value: string): string { return Buffer.from(value).toString('base64url'); }

export function signPayload(payload: SignedPayload, secret: string): string {
  const encoded = base64url(JSON.stringify(payload));
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyToken(token: string, secret: string, nowSeconds = Math.floor(Date.now() / 1000)):
  | { ok: true; payload: SignedPayload }
  | { ok: false; reason: 'invalid_token' | 'token_expired' } {
  const parts = token.split('.');
  if (parts.length !== 2) return { ok: false, reason: 'invalid_token' };
  const [encoded, signature] = parts;
  const expected = createHmac('sha256', secret).update(encoded).digest('base64url');
  const supplied = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (supplied.length !== expectedBuffer.length || !timingSafeEqual(supplied, expectedBuffer)) return { ok: false, reason: 'invalid_token' };
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedPayload;
    if (payload.v !== 1 || !Number.isInteger(payload.exp) || !Number.isInteger(payload.nbf) || typeof payload.src !== 'string' || !['hls', 'mp4'].includes(payload.typ)) return { ok: false, reason: 'invalid_token' };
    if (nowSeconds >= payload.exp) return { ok: false, reason: 'token_expired' };
    if (nowSeconds < payload.nbf) return { ok: false, reason: 'invalid_token' };
    return { ok: true, payload };
  } catch { return { ok: false, reason: 'invalid_token' }; }
}

export function createToken(src: string, typ: SourceKind, ttlSeconds: number, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): string {
  return signPayload({ v: 1, src, exp: nowSeconds + ttlSeconds, nbf: nowSeconds, typ }, secret);
}
