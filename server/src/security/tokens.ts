import crypto from 'node:crypto';

export function generateSessionToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function verifySessionToken(rawToken: string, storedHash: string | null | undefined): boolean {
  if (!rawToken || !storedHash) return false;
  const candidate = Buffer.from(hashSessionToken(rawToken), 'hex');
  let expected: Buffer;
  try {
    expected = Buffer.from(storedHash, 'hex');
  } catch {
    return false;
  }
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}
