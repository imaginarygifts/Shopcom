import crypto from 'node:crypto';
import type { RuntimeEnv, SqlDb } from './sql.ts';

let ephemeralFallbackSecret: string | null = null;

function getSessionSecret(env: RuntimeEnv): string {
  const configured = (env.SESSION_SECRET || '').trim();
  if (configured) return configured;
  if (!ephemeralFallbackSecret) {
    ephemeralFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralFallbackSecret;
}

export interface TokenPayload {
  sub: string;
  role: 'owner' | 'client';
  clientId?: string;
  displayName: string;
  phone?: string;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export function createSessionToken(
  payload: Omit<TokenPayload, 'exp'>,
  env: RuntimeEnv,
  ttlHours = 12
): string {
  const full: TokenPayload = {
    ...payload,
    exp: Date.now() + ttlHours * 3600 * 1000,
  };
  const data = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret(env)).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string, env: RuntimeEnv): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret(env)).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function authenticateHeader(authHeader: string | null, env: RuntimeEnv): TokenPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  return verifySessionToken(token, env);
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits.slice(-10);
}

export async function getOwnerPasscodeStatus(
  db: SqlDb,
  env: RuntimeEnv
): Promise<{ envConfigured: boolean; claimed: boolean; needsBootstrap: boolean }> {
  const envPass = (env.OWNER_ADMIN_PASSCODE || '').trim();
  if (envPass.length > 0) {
    return { envConfigured: true, claimed: true, needsBootstrap: false };
  }
  const row = await db.get<{ value: string }>('SELECT value FROM system_config WHERE key = ?', 'owner_passcode_hash');
  const claimed = Boolean(row && row.value.length > 0);
  return { envConfigured: false, claimed, needsBootstrap: !claimed };
}

export async function claimOwnerPasscode(
  db: SqlDb,
  env: RuntimeEnv,
  passcode: string
): Promise<{ ok: boolean; error?: string }> {
  const status = await getOwnerPasscodeStatus(db, env);
  if (!status.needsBootstrap) {
    return { ok: false, error: 'Owner admin access is already configured.' };
  }
  if (passcode.trim().length < 6) {
    return { ok: false, error: 'Passcode must be at least 6 characters.' };
  }
  const hashed = hashPassword(passcode.trim());
  await db.run('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)', 'owner_passcode_hash', hashed);
  return { ok: true };
}

export async function verifyOwnerPasscode(
  db: SqlDb,
  env: RuntimeEnv,
  passcode: string
): Promise<boolean> {
  const envPass = (env.OWNER_ADMIN_PASSCODE || '').trim();
  if (envPass.length > 0) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPass);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  const row = await db.get<{ value: string }>('SELECT value FROM system_config WHERE key = ?', 'owner_passcode_hash');
  if (!row || !row.value) return false;
  return verifyPassword(passcode, row.value);
}
