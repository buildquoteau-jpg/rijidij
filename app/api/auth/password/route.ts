import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';
import { hashPassword } from '@/lib/server/crypto';

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: { newPassword?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  if (newPassword.length < 8) {
    return Response.json({ error: 'Password must be at least 8 characters' }, { status: 400 });
  }

  const { hash, salt } = await hashPassword(newPassword);
  await env.DB.prepare(
    "UPDATE owners SET password_hash = ?, password_salt = ?, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(hash, salt, auth.owner.id)
    .run();

  return Response.json({ ok: true });
}
