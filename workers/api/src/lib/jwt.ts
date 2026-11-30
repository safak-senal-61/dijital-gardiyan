/** HS256 imzalı, bağımlılıksız JWT. Anahtar yalnızca Worker secret'ında tutulur. */

import { encoder, fromBase64Url, toBase64Url } from './crypto';

export type TokenClaims = {
  sub: string;
  sid: string;
  ver: number;
  iat: number;
  exp: number;
};

function toJson(value: unknown): Uint8Array {
  return encoder.encode(JSON.stringify(value));
}

async function importKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

export async function signToken(
  claims: Omit<TokenClaims, 'iat' | 'exp'>,
  secret: string,
  ttlSeconds: number,
): Promise<string> {
  if (secret.length < 32) throw new Error('AUTH_SECRET en az 32 karakter olmalı');
  const issuedAt = Math.floor(Date.now() / 1000);
  const body: TokenClaims = { ...claims, iat: issuedAt, exp: issuedAt + ttlSeconds };
  const head = toBase64Url(toJson({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64Url(toJson(body));
  const data = `${head}.${payload}`;
  const signature = await crypto.subtle.sign('HMAC', await importKey(secret), encoder.encode(data));
  return `${data}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifyToken(token: string, secret: string): Promise<TokenClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [head, payload, signature] = parts as [string, string, string];
  const valid = await crypto.subtle.verify(
    'HMAC',
    await importKey(secret),
    fromBase64Url(signature) as unknown as BufferSource,
    encoder.encode(`${head}.${payload}`),
  );
  if (!valid) return null;

  try {
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as TokenClaims;
    if (typeof claims.sub !== 'string' || typeof claims.exp !== 'number') return null;
    if (claims.exp * 1000 <= Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}
