import { env } from 'cloudflare:workers';
import { createSessionCookie, getSessionSecret } from '@/lib/server/auth';
import { verifyPassword } from '@/lib/server/crypto';

interface OwnerRow {
  id: string;
  email: string;
  password_hash: string;
  password_salt: string;
}

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_SECONDS = 15 * 60; // 15 minutes

interface RateLimitRow {
  key: string;
  attempts: number;
  window_start: number;
  locked_until: number;
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 128);
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded.slice(0, 128);
  return 'unknown';
}

async function getActiveLockSeconds(keys: string[], now: number): Promise<number> {
  const rows = await Promise.all(
    keys.map((key) =>
      env.DB.prepare('SELECT key, attempts, window_start, locked_until FROM login_attempts WHERE key = ?')
        .bind(key)
        .first<RateLimitRow>(),
    ),
  );
  let maxRemaining = 0;
  for (const row of rows) {
    if (row && row.locked_until > now) {
      maxRemaining = Math.max(maxRemaining, row.locked_until - now);
    }
  }
  return maxRemaining;
}

async function recordFailedAttempt(keys: string[], now: number): Promise<number> {
  let maxLockRemaining = 0;
  for (const key of keys) {
    const existing = await env.DB.prepare(
      'SELECT key, attempts, window_start, locked_until FROM login_attempts WHERE key = ?',
    )
      .bind(key)
      .first<RateLimitRow>();

    const inWindow = existing && now - existing.window_start < WINDOW_SECONDS;
    const nextAttempts = inWindow ? existing.attempts + 1 : 1;
    const nextWindowStart = inWindow ? existing.window_start : now;
    const nextLockedUntil = nextAttempts >= MAX_FAILED_ATTEMPTS ? now + WINDOW_SECONDS : 0;

    await env.DB.prepare(
      `INSERT INTO login_attempts (key, attempts, window_start, locked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         attempts = excluded.attempts,
         window_start = excluded.window_start,
         locked_until = excluded.locked_until`,
    )
      .bind(key, nextAttempts, nextWindowStart, nextLockedUntil)
      .run();

    if (nextLockedUntil > now) {
      maxLockRemaining = Math.max(maxLockRemaining, nextLockedUntil - now);
    }
  }
  return maxLockRemaining;
}

async function clearAttempts(keys: string[]): Promise<void> {
  await Promise.all(
    keys.map((key) => env.DB.prepare('DELETE FROM login_attempts WHERE key = ?').bind(key).run()),
  );
}

function tooManyAttemptsResponse(retryAfterSeconds: number): Response {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return Response.json(
    {
      error: `Too many failed login attempts. Please wait ${minutes} minute${minutes === 1 ? '' : 's'} and try again.`,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSeconds),
        'Cache-Control': 'no-store',
      },
    },
  );
}

export async function POST(request: Request): Promise<Response> {
  if (!getSessionSecret()) {
    console.error(JSON.stringify({ event: 'auth.login.misconfigured', reason: 'SESSION_SECRET missing' }));
    return Response.json({ error: 'Server authentication is not configured' }, { status: 500 });
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !password) {
    return Response.json({ error: 'Email and password are required' }, { status: 400 });
  }

  const now = Math.floor(Date.now() / 1000);
  const rateKeys = [`ip:${getClientIp(request)}`, `email:${email}`];

  // Check lockout BEFORE fetching/hashing passwords so brute-force requests cannot burn PBKDF2 CPU
  const activeLock = await getActiveLockSeconds(rateKeys, now);
  if (activeLock > 0) {
    return tooManyAttemptsResponse(activeLock);
  }

  const owner = await env.DB.prepare(
    'SELECT id, email, password_hash, password_salt FROM owners WHERE lower(email) = ?',
  )
    .bind(email)
    .first<OwnerRow>();

  if (!owner) {
    const lockedFor = await recordFailedAttempt(rateKeys, now);
    if (lockedFor > 0) return tooManyAttemptsResponse(lockedFor);
    return Response.json({ error: 'Incorrect email or password' }, { status: 401 });
  }

  const valid = await verifyPassword(password, owner.password_hash, owner.password_salt);
  if (!valid) {
    const lockedFor = await recordFailedAttempt(rateKeys, now);
    if (lockedFor > 0) return tooManyAttemptsResponse(lockedFor);
    return Response.json({ error: 'Incorrect email or password' }, { status: 401 });
  }

  await clearAttempts(rateKeys);

  const cookie = await createSessionCookie({ id: owner.id, email: owner.email }, request);
  return Response.json(
    { user: { id: owner.id, email: owner.email } },
    {
      headers: {
        'Set-Cookie': cookie,
        'Cache-Control': 'no-store',
      },
    },
  );
}
