import { env } from 'cloudflare:workers';
import { sha256Hex, signSessionToken, verifySessionToken } from './crypto';

export const SESSION_COOKIE_NAME = 'sws_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface OwnerUser {
  id: string;
  email: string;
}

export function getSessionSecret(): string | null {
  const secret = env.SESSION_SECRET;
  if (typeof secret !== 'string' || secret.trim().length < 16) {
    return null;
  }
  return secret;
}

function parseCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (rawKey === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

export async function getOwnerFromRequest(request: Request): Promise<OwnerUser | null> {
  const secret = getSessionSecret();
  if (!secret) return null;

  const token = parseCookie(request.headers.get('cookie'), SESSION_COOKIE_NAME);
  if (!token) return null;

  const payload = await verifySessionToken(token, secret);
  if (!payload) return null;

  const row = await env.DB.prepare('SELECT id, email FROM owners WHERE id = ?')
    .bind(payload.sub)
    .first<OwnerUser>();

  if (!row) return null;
  return { id: row.id, email: row.email };
}

export async function requireOwner(
  request: Request,
): Promise<{ owner: OwnerUser; response?: never } | { owner?: never; response: Response }> {
  const owner = await getOwnerFromRequest(request);
  if (!owner) {
    return {
      response: Response.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  return { owner };
}

/**
 * Accepts either a signed-in owner session cookie OR a personal Vault Share Bearer token
 * (used by iPhone Share Sheet Shortcuts and Email-to-Vault Workers).
 */
export async function requireOwnerOrVaultToken(
  request: Request,
): Promise<{ ok: true; source: 'session' | 'token'; response?: never } | { ok?: never; response: Response }> {
  const owner = await getOwnerFromRequest(request);
  if (owner) {
    return { ok: true, source: 'session' };
  }

  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  if (match?.[1]) {
    const tokenHash = await sha256Hex(match[1].trim());
    const tokenRow = await env.DB.prepare('SELECT id FROM vault_tokens WHERE token_hash = ?')
      .bind(tokenHash)
      .first<{ id: string }>();
    if (tokenRow) {
      await env.DB.prepare("UPDATE vault_tokens SET last_used_at = datetime('now') WHERE id = ?")
        .bind(tokenRow.id)
        .run();
      return { ok: true, source: 'token' };
    }
  }

  return {
    response: Response.json({ error: 'Unauthorized' }, { status: 401 }),
  };
}

export async function createSessionCookie(owner: OwnerUser, request: Request): Promise<string> {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured');
  }
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const token = await signSessionToken({ sub: owner.id, email: owner.email, exp }, secret);
  const isHttps = new URL(request.url).protocol === 'https:';
  const secureFlag = isHttps ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secureFlag}`;
}

export function clearSessionCookie(request: Request): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const secureFlag = isHttps ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secureFlag}`;
}
