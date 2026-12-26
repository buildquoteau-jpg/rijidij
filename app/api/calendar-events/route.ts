import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

export async function GET(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { results } = await env.DB.prepare(
    'SELECT id, title, date, type, note, recurring, created_at FROM calendar_events ORDER BY date ASC, created_at ASC',
  ).all();

  return Response.json({ data: results }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: {
    title?: unknown;
    date?: unknown;
    type?: unknown;
    note?: unknown;
    recurring?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const type = typeof body.type === 'string' ? body.type.trim() : 'reminder';
  const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim() : null;
  const recurring =
    typeof body.recurring === 'string' && body.recurring.trim() ? body.recurring.trim() : null;

  if (!title || !date) {
    return Response.json({ error: 'Title and date are required' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO calendar_events (id, title, date, type, note, recurring) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(id, title, date, type, note, recurring)
    .run();

  return Response.json(
    { data: { id, title, date, type, note, recurring } },
    { status: 201 },
  );
}
