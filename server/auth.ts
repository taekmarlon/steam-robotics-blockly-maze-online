import crypto from 'node:crypto';

const DEFAULT_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function deriveSigningSecret(adminPin: string): string {
  const extra = process.env.ADMIN_TOKEN_SECRET || 'steam-robotics-online-v1';
  return `${extra}:${adminPin}`;
}

/**
 * Issues a stateless HMAC-SHA256 signed Admin token so Vercel Serverless
 * instances can verify Teacher/Host sessions across cold starts & regions
 * without requiring sticky in-memory state.
 */
export function issueStatelessAdminToken(
  adminPin: string,
  ttlMs = DEFAULT_TOKEN_TTL_MS
): string {
  const expiresAt = Date.now() + ttlMs;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${expiresAt}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', deriveSigningSecret(adminPin))
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function verifyStatelessAdminToken(
  token: string,
  adminPin: string
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expiresStr, nonce, providedSig] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() || !nonce) {
    return false;
  }

  const payload = `${expiresStr}.${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', deriveSigningSecret(adminPin))
    .update(payload)
    .digest('hex');

  const a = Buffer.from(providedSig, 'utf-8');
  const b = Buffer.from(expectedSig, 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
