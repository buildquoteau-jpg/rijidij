import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

export async function GET(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const domain = new URL(request.url).searchParams.get('domain');
  const stmt =
    domain && domain !== 'all'
      ? env.DB.prepare('SELECT * FROM agent_memories WHERE domain = ? ORDER BY created_at DESC').bind(domain)
      : env.DB.prepare('SELECT * FROM agent_memories ORDER BY created_at DESC');

  const { results } = await stmt.all();
  return Response.json({ data: results }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: { domain?: unknown; category?: unknown; fact?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const fact = typeof body.fact === 'string' ? body.fact.trim() : '';
  if (!fact) {
    return Response.json({ error: 'Memory fact is required' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  const domain = typeof body.domain === 'string' && body.domain.trim() ? body.domain.trim() : 'general';
  const category =
    typeof body.category === 'string' && body.category.trim() ? body.category.trim() : 'fact';

  await env.DB.prepare(
    'INSERT INTO agent_memories (id, domain, category, fact) VALUES (?, ?, ?, ?)',
  )
    .bind(id, domain, category, fact)
    .run();

  return Response.json({ data: { id, domain, category, fact } }, { status: 201 });
}
