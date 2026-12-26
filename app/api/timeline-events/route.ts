import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

interface TimelineRow {
  id: string;
  chapter: string;
  year: number | null;
  description: string;
  significant: number;
  created_at: string;
}

export async function GET(): Promise<Response> {
  const { results } = await env.DB.prepare(
    'SELECT id, chapter, year, description, significant, created_at FROM timeline_events ORDER BY year ASC, created_at ASC',
  ).all<TimelineRow>();

  const data = results.map((row) => ({
    ...row,
    significant: Boolean(row.significant),
  }));

  return Response.json({ data });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: { chapter?: unknown; year?: unknown; description?: unknown; significant?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const chapter = typeof body.chapter === 'string' ? body.chapter.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const year =
    body.year === null || body.year === undefined || body.year === ''
      ? null
      : Number(body.year);
  const significant = Boolean(body.significant);

  if (!chapter || !description || (year !== null && !Number.isInteger(year))) {
    return Response.json({ error: 'Chapter and description are required' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO timeline_events (id, chapter, year, description, significant) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(id, chapter, year, description, significant ? 1 : 0)
    .run();

  return Response.json(
    { data: { id, chapter, year, description, significant } },
    { status: 201 },
  );
}
