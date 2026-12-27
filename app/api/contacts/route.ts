import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

export async function GET(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const domain = new URL(request.url).searchParams.get('domain');
  const stmt =
    domain && domain !== 'all'
      ? env.DB.prepare('SELECT * FROM contacts WHERE domain = ? ORDER BY name ASC').bind(domain)
      : env.DB.prepare('SELECT * FROM contacts ORDER BY domain ASC, name ASC');

  const { results } = await stmt.all();
  return Response.json({ data: results }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: {
    domain?: unknown;
    name?: unknown;
    business?: unknown;
    role?: unknown;
    phone?: unknown;
    email?: unknown;
    notes?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    return Response.json({ error: 'Contact name is required' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  const domain = typeof body.domain === 'string' && body.domain.trim() ? body.domain.trim() : 'general';
  const business = typeof body.business === 'string' && body.business.trim() ? body.business.trim() : null;
  const role = typeof body.role === 'string' && body.role.trim() ? body.role.trim() : null;
  const phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null;
  const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null;
  const notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null;

  await env.DB.prepare(
    `INSERT INTO contacts (id, domain, name, business, role, phone, email, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, domain, name, business, role, phone, email, notes)
    .run();

  return Response.json(
    { data: { id, domain, name, business, role, phone, email, notes } },
    { status: 201 },
  );
}
