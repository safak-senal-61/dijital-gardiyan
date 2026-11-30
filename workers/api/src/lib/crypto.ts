/**
 * Web Crypto tabanlı yardımcılar. Node, Workers ve tarayıcıda aynı kod çalışır;
 * harici bağımlılık yoktur.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export const encoder = new TextEncoder();

export function base64Encode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += ALPHABET[a >> 2];
    out += ALPHABET[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : ALPHABET[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : ALPHABET[c & 63];
  }
  return out;
}

export function base64Decode(value: string): Uint8Array<ArrayBuffer> {
  const clean = value.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(new ArrayBuffer(Math.floor((clean.length * 3) / 4)));
  let index = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = ALPHABET.indexOf(clean[i] ?? 'A');
    const c1 = ALPHABET.indexOf(clean[i + 1] ?? 'A');
    const c2 = ALPHABET.indexOf(clean[i + 2] ?? 'A');
    const c3 = ALPHABET.indexOf(clean[i + 3] ?? 'A');
    if (index < out.length) out[index++] = (c0 << 2) | (c1 >> 4);
    if (index < out.length && clean[i + 2] !== undefined) out[index++] = ((c1 & 15) << 4) | (c2 >> 2);
    if (index < out.length && clean[i + 3] !== undefined) out[index++] = ((c2 & 3) << 6) | c3;
  }
  return out;
}

export function toBase64Url(bytes: Uint8Array): string {
  return base64Encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  return base64Decode(value.replace(/-/g, '+').replace(/_/g, '/'));
}

export function randomHex(byteLength = 32): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function uuid(): string {
  return crypto.randomUUID();
}

/** PBKDF2-SHA256 ile parola türetir; dönen değer base64 tuz + base64 anahtar. */
export async function hashPassword(
  password: string,
  iterations: number,
  saltB64?: string,
): Promise<{ hash: string; salt: string; iterations: number }> {
  if (!Number.isFinite(iterations) || iterations < 10_000) {
    throw new Error('PBKDF2 turu çok düşük');
  }
  const salt: Uint8Array<ArrayBuffer> = saltB64
    ? fromBase64Url(saltB64)
    : crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
  return { hash: toBase64Url(new Uint8Array(bits)), salt: toBase64Url(salt), iterations };
}

/** Sabit zamanlı karşılaştırma: uzunluk sızıntısını da kapatır. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(
  password: string,
  expectedHash: string,
  salt: string,
  iterations: number,
): Promise<boolean> {
  const { hash } = await hashPassword(password, iterations, salt);
  return timingSafeEqual(hash, expectedHash);
}
