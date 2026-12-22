import type { RuntimeEnv, SqlDb } from './sql.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let ephemeralFallbackSecret: string | null = null;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(input: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < input.length; i++) {
    binary += String.fromCharCode(input[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function getSessionSecret(env: RuntimeEnv): string {
  const configured = (env.SESSION_SECRET || '').trim();
  if (configured) return configured;
  if (!ephemeralFallbackSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    ephemeralFallbackSecret = toHex(bytes);
  }
  return ephemeralFallbackSecret;
}

export function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `${prefix}_${toHex(bytes)}`;
}

export function randomOtpCode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

export function randomDigits(min: number, max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return min + (arr[0] % (max - min + 1));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100000, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2$${toHex(salt)}$${toHex(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  try {
    const salt = fromHex(parts[1]);
    const expectedHex = parts[2];
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100000, hash: 'SHA-256' },
      key,
      256
    );
    return constantTimeEqual(toHex(new Uint8Array(bits)), expectedHex);
  } catch {
    return false;
  }
}

export interface TokenPayload {
  sub: string;
  role: 'owner' | 'customer' | 'client';
  userId?: string;
  clientId?: string;
  email?: string;
  displayName: string;
  phone?: string;
  exp: number;
}

async function hmacSign(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

export async function createSessionToken(
  payload: Omit<TokenPayload, 'exp'>,
  env: RuntimeEnv,
  ttlHours = 12
): Promise<string> {
  const full: TokenPayload = {
    ...payload,
    exp: Date.now() + ttlHours * 3600 * 1000,
  };
  const data = toBase64Url(encoder.encode(JSON.stringify(full)));
  const sig = await hmacSign(data, getSessionSecret(env));
  return `${data}.${sig}`;
}

export async function verifySessionToken(token: string, env: RuntimeEnv): Promise<TokenPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = await hmacSign(data, getSessionSecret(env));
  if (!constantTimeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(decoder.decode(fromBase64Url(data))) as TokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function authenticateHeader(authHeader: string | null, env: RuntimeEnv): Promise<TokenPayload | null> {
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
  const hashed = await hashPassword(passcode.trim());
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
    return constantTimeEqual(passcode, envPass);
  }
  const row = await db.get<{ value: string }>('SELECT value FROM system_config WHERE key = ?', 'owner_passcode_hash');
  if (!row || !row.value) return false;
  return verifyPassword(passcode, row.value);
}
