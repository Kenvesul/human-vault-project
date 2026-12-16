import { createHash, randomBytes } from 'node:crypto';

/**
 * Canonical JSON: object keys sorted, `undefined` members dropped, no whitespace.
 * Two processes that build the same value always produce the same bytes, so hashes agree.
 */
export function canonical(value: unknown): string {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Canonical JSON cannot hold a non-finite number');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return '[' + value.map((v) => canonical(v)).join(',') + ']';
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical(obj[k])).join(',') + '}';
}

export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function shortHash(text: string, length = 10): string {
  return sha256(text).slice(0, length);
}

export function randomHex(bytes = 4): string {
  return randomBytes(bytes).toString('hex');
}

/** Line endings normalised so a file hashes the same on Windows and Unix checkouts. */
export function textFingerprint(text: string): string {
  return sha256(text.replace(/\r\n/g, '\n'));
}
