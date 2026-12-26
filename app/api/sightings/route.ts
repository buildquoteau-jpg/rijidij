import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

interface SightingRow {
  id: string;
  date: string;
  species: string;
  note: string | null;
  threatened: number;
  created_at: string;
}

export async function GET(): Promise<Response> {
  const { results } = await env.DB.prepare(
    'SELECT id, date, species, note, threatened, created_at FROM sightings ORDER BY date DESC, created_at DESC',
  ).all<SightingRow>();

  const data = results.map((row) => ({
    ...row,
    threatened: Boolean(row.threatened),
  }));

  return Response.json({ data });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: { date?: unknown; species?: unknown; note?: unknown; threatened?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const species = typeof body.species === 'string' ? body.species.trim() : '';
  const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim() : null;
  const threatened = Boolean(body.threatened);

  if (!date || !species) {
    return Response.json({ error: 'Date and species are required' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO sightings (id, date, species, note, threatened) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(id, date, species, note, threatened ? 1 : 0)
    .run();

  return Response.json({ data: { id, date, species, note, threatened } }, { status: 201 });
}
