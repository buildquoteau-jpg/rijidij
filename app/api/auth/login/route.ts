import { env } from 'cloudflare:workers';
import { createSessionCookie, getSessionSecret } from '@/lib/server/auth';
import { verifyPassword } from '@/lib/server/crypto';

interface OwnerRow {
  id: string;
  email: string;
  password_hash: string;
  password_salt: string;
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

  const owner = await env.DB.prepare(
    'SELECT id, email, password_hash, password_salt FROM owners WHERE lower(email) = ?',
  )
    .bind(email)
    .first<OwnerRow>();

  if (!owner) {
    return Response.json({ error: 'Incorrect email or password' }, { status: 401 });
  }

  const valid = await verifyPassword(password, owner.password_hash, owner.password_salt);
  if (!valid) {
    return Response.json({ error: 'Incorrect email or password' }, { status: 401 });
  }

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
