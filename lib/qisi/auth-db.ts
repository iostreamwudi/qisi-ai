import 'server-only';

import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { Pool } from 'pg';
import { cookiesAreSecure } from '@/lib/server/cookie-secure';
import {
  OWNER_ROLES,
  type OwnerAuthMethod,
  type OwnerAuthMethodResult,
  type OwnerAuthRequest,
  type OwnerPrincipal,
} from '@/lib/server/identity/types';

export const QISI_SESSION_COOKIE = 'qisi_session';
export const QISI_USER_OWNER_PREFIX = 'user:';
const SESSION_TTL_DAYS = 30;
const SESSION_TTL_SECONDS = SESSION_TTL_DAYS * 24 * 60 * 60;

export interface QisiAccountSummary {
  readonly id: string;
  readonly identifier: string;
  readonly displayName: string;
  readonly ownerId: string;
  readonly createdAt: string;
}

const globalForAuthPg = globalThis as typeof globalThis & {
  __qisiAuthPool?: Pool;
  __qisiAuthSchemaReady?: Promise<void>;
};

function getPool(): Pool | null {
  if (!process.env.DATABASE_URL?.trim()) return null;
  if (!globalForAuthPg.__qisiAuthPool) {
    globalForAuthPg.__qisiAuthPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 6,
      idleTimeoutMillis: 30_000,
    });
  }
  return globalForAuthPg.__qisiAuthPool;
}

async function ensureAuthSchema(): Promise<Pool> {
  const pool = getPool();
  if (!pool) {
    throw new Error('服务器未配置 DATABASE_URL，暂无法启用云端账号同步。');
  }
  if (!globalForAuthPg.__qisiAuthSchemaReady) {
    globalForAuthPg.__qisiAuthSchemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS qisi_accounts (
          id TEXT PRIMARY KEY,
          identifier TEXT UNIQUE NOT NULL,
          display_name TEXT NOT NULL DEFAULT '',
          password_hash TEXT NOT NULL,
          owner_id TEXT UNIQUE NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS qisi_auth_sessions (
          token_hash TEXT PRIMARY KEY,
          account_id TEXT NOT NULL REFERENCES qisi_accounts(id) ON DELETE CASCADE,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_qisi_auth_sessions_account
          ON qisi_auth_sessions (account_id);
        CREATE INDEX IF NOT EXISTS idx_qisi_auth_sessions_expires
          ON qisi_auth_sessions (expires_at);
      `);
    })();
  }
  await globalForAuthPg.__qisiAuthSchemaReady;
  return pool;
}

export function normalizeIdentifier(raw: string): string {
  return (raw || '').trim().toLowerCase();
}

export function validateIdentifier(identifier: string): string | null {
  if (identifier.length < 3 || identifier.length > 64) {
    return '账号或邮箱长度需在 3 到 64 个字符之间';
  }
  if (!/^[a-z0-9._+-]+(?:@[a-z0-9.-]+\.[a-z]{2,})?$/.test(identifier)) {
    return '请输入合法的邮箱地址或字母/数字/下划线账号名';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password || password.length < 6 || password.length > 72) {
    return '密码长度需在 6 到 72 位之间';
  }
  return null;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function readCookieFromHeaders(headers: Headers, name: string): string | undefined {
  const raw = headers.get('cookie');
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function buildQisiSessionCookie(rawToken: string): string {
  const secure = cookiesAreSecure() ? '; Secure' : '';
  return `${QISI_SESSION_COOKIE}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure}`;
}

export function buildClearQisiSessionCookie(): string {
  const secure = cookiesAreSecure() ? '; Secure' : '';
  return `${QISI_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export async function registerQisiAccount(input: {
  identifier: string;
  password: string;
  displayName?: string;
}): Promise<QisiAccountSummary> {
  const identifier = normalizeIdentifier(input.identifier);
  const idErr = validateIdentifier(identifier);
  if (idErr) throw new Error(idErr);
  const pwErr = validatePassword(input.password);
  if (pwErr) throw new Error(pwErr);

  const pool = await ensureAuthSchema();
  const existing = await pool.query('SELECT id FROM qisi_accounts WHERE identifier = $1', [
    identifier,
  ]);
  if (existing.rowCount && existing.rowCount > 0) {
    throw new Error('该邮箱或账号已注册，请直接登录');
  }

  const id = `acc_${crypto.randomBytes(10).toString('hex')}`;
  const ownerId = `${QISI_USER_OWNER_PREFIX}${id}`;
  const displayName =
    (input.displayName || '').trim().slice(0, 32) || identifier.split('@')[0] || '教师';
  const passwordHash = hashPassword(input.password);

  const res = await pool.query(
    `INSERT INTO qisi_accounts (id, identifier, display_name, password_hash, owner_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, identifier, display_name, owner_id, created_at`,
    [id, identifier, displayName, passwordHash, ownerId],
  );
  const row = res.rows[0];
  return {
    id: row.id,
    identifier: row.identifier,
    displayName: row.display_name,
    ownerId: row.owner_id,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function verifyQisiAccountCredentials(input: {
  identifier: string;
  password: string;
}): Promise<QisiAccountSummary> {
  const identifier = normalizeIdentifier(input.identifier);
  if (!identifier || !input.password) {
    throw new Error('请输入账号/邮箱和密码');
  }
  const pool = await ensureAuthSchema();
  const res = await pool.query(
    `SELECT id, identifier, display_name, password_hash, owner_id, created_at
     FROM qisi_accounts
     WHERE identifier = $1`,
    [identifier],
  );
  if (!res.rowCount || res.rowCount === 0) {
    throw new Error('账号不存在或密码错误');
  }
  const row = res.rows[0];
  if (!verifyPassword(input.password, row.password_hash)) {
    throw new Error('账号不存在或密码错误');
  }
  return {
    id: row.id,
    identifier: row.identifier,
    displayName: row.display_name,
    ownerId: row.owner_id,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function createQisiAuthSession(accountId: string): Promise<string> {
  const pool = await ensureAuthSchema();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  await pool.query(
    `INSERT INTO qisi_auth_sessions (token_hash, account_id, expires_at)
     VALUES ($1, $2, $3)`,
    [tokenHash, accountId, expiresAt],
  );
  // Opportunistic expired session cleanup
  void pool.query(`DELETE FROM qisi_auth_sessions WHERE expires_at < NOW()`).catch(() => {});
  return rawToken;
}

export async function resolveQisiSessionAccount(
  rawToken: string | undefined,
): Promise<QisiAccountSummary | null> {
  if (!rawToken || rawToken.length < 32) return null;
  const pool = getPool();
  if (!pool) return null;
  try {
    await ensureAuthSchema();
    const tokenHash = sha256Hex(rawToken);
    const res = await pool.query(
      `SELECT a.id, a.identifier, a.display_name, a.owner_id, a.created_at
       FROM qisi_auth_sessions s
       JOIN qisi_accounts a ON a.id = s.account_id
       WHERE s.token_hash = $1 AND s.expires_at > NOW()
       LIMIT 1`,
      [tokenHash],
    );
    if (!res.rowCount || res.rowCount === 0) return null;
    const row = res.rows[0];
    return {
      id: row.id,
      identifier: row.identifier,
      displayName: row.display_name,
      ownerId: row.owner_id,
      createdAt: new Date(row.created_at).toISOString(),
    };
  } catch {
    return null;
  }
}

export async function deleteQisiAuthSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const pool = getPool();
  if (!pool) return;
  try {
    await ensureAuthSchema();
    await pool.query(`DELETE FROM qisi_auth_sessions WHERE token_hash = $1`, [sha256Hex(rawToken)]);
  } catch {
    // Best-effort logout cleanup
  }
}

/**
 * Seamlessly migrates all Qisi-owned records (lesson plans, teacher profile,
 * telemetry events) from a browser's previous anonymous ownerId to a signed-in
 * account's permanent ownerId without overwriting existing account records.
 */
export async function mergeQisiAnonymousOwnerData(
  fromOwnerId: string,
  toOwnerId: string,
): Promise<{ movedLessons: number; mergedProfile: boolean }> {
  if (!fromOwnerId || !toOwnerId || fromOwnerId === toOwnerId) {
    return { movedLessons: 0, mergedProfile: false };
  }
  const pool = getPool();
  if (!pool) return { movedLessons: 0, mergedProfile: false };

  let movedLessons = 0;
  let mergedProfile = false;

  try {
    const lessonRes = await pool.query(
      `UPDATE qisi_lesson_plans
       SET owner_id = $2, updated_at = NOW()
       WHERE owner_id = $1 AND owner_id <> '__public_seed__'`,
      [fromOwnerId, toOwnerId],
    );
    movedLessons = lessonRes.rowCount ?? 0;
  } catch {
    // Table may not exist yet if no lesson plans were created
  }

  try {
    const targetProfile = await pool.query(
      `SELECT owner_id FROM qisi_teacher_profiles WHERE owner_id = $1`,
      [toOwnerId],
    );
    if (!targetProfile.rowCount || targetProfile.rowCount === 0) {
      const moved = await pool.query(
        `UPDATE qisi_teacher_profiles SET owner_id = $2, updated_at = NOW() WHERE owner_id = $1`,
        [fromOwnerId, toOwnerId],
      );
      mergedProfile = (moved.rowCount ?? 0) > 0;
    }
  } catch {
    // Best-effort profile merge
  }

  try {
    await pool.query(`UPDATE qisi_telemetry_events SET owner_id = $2 WHERE owner_id = $1`, [
      fromOwnerId,
      toOwnerId,
    ]);
  } catch {
    // Best-effort telemetry merge
  }

  return { movedLessons, mergedProfile };
}

function accountToPrincipal(account: QisiAccountSummary): OwnerPrincipal {
  return {
    ownerId: account.ownerId,
    kind: 'user',
    roles: new Set<string>([OWNER_ROLES.coursePublish]),
    assurance: 'verified',
    channel: 'qisi-account',
  };
}

/**
 * First-class OpenMAIC OwnerAuthMethod for Qisi lightweight accounts.
 * When a valid `qisi_session` cookie is present, authenticates as `user:acc_...`;
 * otherwise returns `not-applicable` so unauthenticated teachers still enjoy
 * zero-friction anonymous fallback.
 */
export const qisiAccountAuthMethod: OwnerAuthMethod = {
  name: 'qisiAccount',
  async authenticate(req: OwnerAuthRequest): Promise<OwnerAuthMethodResult> {
    const rawToken = readCookieFromHeaders(req.headers, QISI_SESSION_COOKIE);
    if (!rawToken) return { status: 'not-applicable' };
    const account = await resolveQisiSessionAccount(rawToken);
    if (!account) {
      // Stale or revoked cookie: fall back cleanly instead of locking user out with 401
      return { status: 'not-applicable' };
    }
    return { status: 'authenticated', principal: accountToPrincipal(account) };
  },
  async authenticateFromContext(): Promise<OwnerAuthMethodResult> {
    const jar = await cookies();
    const rawToken = jar.get(QISI_SESSION_COOKIE)?.value;
    if (!rawToken) return { status: 'not-applicable' };
    const account = await resolveQisiSessionAccount(rawToken);
    if (!account) return { status: 'not-applicable' };
    return { status: 'authenticated', principal: accountToPrincipal(account) };
  },
  describeStoredOwner(ownerId: string) {
    if (ownerId.startsWith(QISI_USER_OWNER_PREFIX)) {
      return { kind: 'user', roles: new Set<string>([OWNER_ROLES.coursePublish]) };
    }
    return undefined;
  },
  clearCredential() {
    return [buildClearQisiSessionCookie()];
  },
};
