import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

export async function GET(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const domain = new URL(request.url).searchParams.get('domain');
  const stmt =
    domain && domain !== 'all'
      ? env.DB.prepare('SELECT * FROM equipment WHERE domain = ? ORDER BY name ASC').bind(domain)
      : env.DB.prepare('SELECT * FROM equipment ORDER BY domain ASC, name ASC');

  const { results } = await stmt.all();
  return Response.json({ data: results }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: {
    domain?: unknown;
    name?: unknown;
    brand_model?: unknown;
    purchased_from?: unknown;
    purchase_date?: unknown;
    warranty_until?: unknown;
    notes?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    return Response.json({ error: 'Equipment name is required' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  const domain = typeof body.domain === 'string' && body.domain.trim() ? body.domain.trim() : 'water';
  const brand_model =
    typeof body.brand_model === 'string' && body.brand_model.trim() ? body.brand_model.trim() : null;
  const purchased_from =
    typeof body.purchased_from === 'string' && body.purchased_from.trim()
      ? body.purchased_from.trim()
      : null;
  const purchase_date =
    typeof body.purchase_date === 'string' && body.purchase_date.trim()
      ? body.purchase_date.trim()
      : null;
  const warranty_until =
    typeof body.warranty_until === 'string' && body.warranty_until.trim()
      ? body.warranty_until.trim()
      : null;
  const notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null;

  await env.DB.prepare(
    `INSERT INTO equipment (id, domain, name, brand_model, purchased_from, purchase_date, warranty_until, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, domain, name, brand_model, purchased_from, purchase_date, warranty_until, notes)
    .run();

  return Response.json(
    { data: { id, domain, name, brand_model, purchased_from, purchase_date, warranty_until, notes } },
    { status: 201 },
  );
}
