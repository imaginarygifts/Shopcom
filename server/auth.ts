import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, hashPassword, verifyPassword } from './db.ts';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface TokenPayload {
  sub: string;
  role: 'owner' | 'client';
  clientId?: string;
  displayName: string;
  phone?: string;
  exp: number;
}

export function createSessionToken(payload: Omit<TokenPayload, 'exp'>, ttlHours = 12): string {
  const full: TokenPayload = {
    ...payload,
    exp: Date.now() + ttlHours * 3600 * 1000,
  };
  const data = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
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

export interface AuthenticatedRequest extends Request {
  session?: TokenPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.session = payload;
  next();
}

export function requireOwner(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.session || req.session.role !== 'owner') {
    res.status(403).json({ error: 'ShopCom Owner administrator privileges required.' });
    return;
  }
  next();
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits.slice(-10);
}

export function getOwnerPasscodeStatus(): { envConfigured: boolean; claimed: boolean; needsBootstrap: boolean } {
  const envPass = (process.env.OWNER_ADMIN_PASSCODE || '').trim();
  if (envPass.length > 0) {
    return { envConfigured: true, claimed: true, needsBootstrap: false };
  }
  const row = db.prepare('SELECT value FROM system_config WHERE key = ?').get('owner_passcode_hash') as
    | { value: string }
    | undefined;
  const claimed = Boolean(row && row.value.length > 0);
  return { envConfigured: false, claimed, needsBootstrap: !claimed };
}

export function claimOwnerPasscode(passcode: string): { ok: boolean; error?: string } {
  const status = getOwnerPasscodeStatus();
  if (!status.needsBootstrap) {
    return { ok: false, error: 'Owner admin access is already configured.' };
  }
  if (passcode.trim().length < 6) {
    return { ok: false, error: 'Passcode must be at least 6 characters.' };
  }
  const hashed = hashPassword(passcode.trim());
  db.prepare('INSERT OR REPLACE INTO system_config (key, value) VALUES (?, ?)').run('owner_passcode_hash', hashed);
  return { ok: true };
}

export function verifyOwnerPasscode(passcode: string): boolean {
  const envPass = (process.env.OWNER_ADMIN_PASSCODE || '').trim();
  if (envPass.length > 0) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPass);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  const row = db.prepare('SELECT value FROM system_config WHERE key = ?').get('owner_passcode_hash') as
    | { value: string }
    | undefined;
  if (!row || !row.value) return false;
  return verifyPassword(passcode, row.value);
}
