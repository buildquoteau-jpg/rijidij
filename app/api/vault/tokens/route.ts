import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';
import { generateOpaqueToken, sha256Hex } from '@/lib/server/crypto';

interface VaultTokenRow {
  id: string;
  label: string;
  created_at: string;
  last_used_at: string | null;
}

export async function GET(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { results } = await env.DB.prepare(
    'SELECT id, label, created_at, last_used_at FROM vault_tokens ORDER BY created_at DESC',
  ).all<VaultTokenRow>();

  return Response.json({ data: results }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: { label?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    // Allow empty body with default label
  }

  const label =
    typeof body.label === 'string' && body.label.trim()
      ? body.label.trim().slice(0, 80)
      : 'iPhone Share Shortcut';

  const id = crypto.randomUUID();
  const rawToken = generateOpaqueToken('sws');
  const tokenHash = await sha256Hex(rawToken);

  await env.DB.prepare('INSERT INTO vault_tokens (id, label, token_hash) VALUES (?, ?, ?)')
    .bind(id, label, tokenHash)
    .run();

  return Response.json(
    {
      data: {
        id,
        label,
        token: rawToken,
      },
    },
    { status: 201, headers: { 'Cache-Control': 'no-store' } },
  );
}
