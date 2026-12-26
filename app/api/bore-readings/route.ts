import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

export async function GET(): Promise<Response> {
  const { results } = await env.DB.prepare(
    'SELECT id, year, month, depth, note, created_at FROM bore_readings ORDER BY year DESC, created_at DESC',
  ).all();

  return Response.json({ data: results });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: { year?: unknown; month?: unknown; depth?: unknown; note?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const year = Number(body.year);
  const month = typeof body.month === 'string' ? body.month.trim() : '';
  const depth = typeof body.depth === 'string' ? body.depth.trim() : '';
  const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim() : null;

  if (!Number.isInteger(year) || year < 1900 || year > 2200 || !month || !depth) {
    return Response.json({ error: 'Valid year, month, and depth are required' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO bore_readings (id, year, month, depth, note) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(id, year, month, depth, note)
    .run();

  return Response.json({ data: { id, year, month, depth, note } }, { status: 201 });
}
