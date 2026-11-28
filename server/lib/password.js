import crypto from 'node:crypto';

const KEY_LENGTH = 64;

/**
 * Membuat hash password dengan scrypt.
 * Format: scrypt$<salt-hex>$<hash-hex>
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Memverifikasi password terhadap hash yang tersimpan (timing-safe).
 */
export function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;

  const derived = crypto.scryptSync(password, salt, KEY_LENGTH);
  const expected = Buffer.from(hash, 'hex');
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}
