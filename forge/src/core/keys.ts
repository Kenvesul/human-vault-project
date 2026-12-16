import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import type { KeyObject } from 'node:crypto';

export interface KeyPair { publicKey: string; privateKey: string }

/** Ed25519 key pair. Public key: base64 SPKI DER. Private key: PKCS#8 PEM. */
export function newKeyPair(): KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return {
    publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

const privateCache = new Map<string, KeyObject>();
const publicCache = new Map<string, KeyObject | null>();

export function signText(privatePem: string, text: string): string {
  let key = privateCache.get(privatePem);
  if (!key) { key = createPrivateKey(privatePem); privateCache.set(privatePem, key); }
  return sign(null, Buffer.from(text, 'utf8'), key).toString('base64');
}

export function verifyText(publicB64: string, text: string, signature: string): boolean {
  let key = publicCache.get(publicB64);
  if (key === undefined) {
    try { key = createPublicKey({ key: Buffer.from(publicB64, 'base64'), format: 'der', type: 'spki' }); }
    catch { key = null; }
    publicCache.set(publicB64, key);
  }
  if (!key) return false;
  try { return verify(null, Buffer.from(text, 'utf8'), key, Buffer.from(signature, 'base64')); }
  catch { return false; }
}

export function publicKeyFromPrivate(privatePem: string): string {
  return createPublicKey(createPrivateKey(privatePem)).export({ type: 'spki', format: 'der' }).toString('base64');
}
