import { env } from 'cloudflare:workers';
import { getOwnerFromRequest, requireOwner } from '@/lib/server/auth';

interface TimelineRow {
  id: string;
  chapter: string;
  year: number | null;
  description: string;
  significant: number;
  photo_id: string | null;
  photo_is_private: number | null;
  created_at: string;
}

export async function GET(request: Request): Promise<Response> {
  const owner = await getOwnerFromRequest(request);
  const { results } = await env.DB.prepare(
    `SELECT t.id, t.chapter, t.year, t.description, t.significant, t.photo_id,
            p.is_private AS photo_is_private, t.created_at
     FROM timeline_events t
     LEFT JOIN photos p ON p.id = t.photo_id
     ORDER BY t.year ASC, t.created_at ASC`,
  ).all<TimelineRow>();

  const data = results.map((row) => {
    const canSeePhoto = Boolean(row.photo_id && (!row.photo_is_private || owner));
    return {
      id: row.id,
      chapter: row.chapter,
      year: row.year,
      description: row.description,
      significant: Boolean(row.significant),
      photo_url: canSeePhoto ? `/api/photos/${row.photo_id}` : null,
      created_at: row.created_at,
    };
  });

  return Response.json({ data });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: {
    chapter?: unknown;
    year?: unknown;
    description?: unknown;
    significant?: unknown;
    photo_id?: unknown;
  };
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
  const photoId = typeof body.photo_id === 'string' && body.photo_id.trim() ? body.photo_id.trim() : null;

  if (!chapter || !description || (year !== null && !Number.isInteger(year))) {
    return Response.json({ error: 'Chapter and description are required' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO timeline_events (id, chapter, year, description, significant, photo_id) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(id, chapter, year, description, significant ? 1 : 0, photoId)
    .run();

  return Response.json(
    {
      data: {
        id,
        chapter,
        year,
        description,
        significant,
        photo_url: photoId ? `/api/photos/${photoId}` : null,
      },
    },
    { status: 201 },
  );
}
