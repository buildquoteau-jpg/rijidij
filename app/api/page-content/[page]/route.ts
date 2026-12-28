import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

const ALLOWED_PAGES = new Set([
  'home',
  'our-story',
  'our-family',
  'orchard',
  'water',
  'wildlife',
  'maps',
  'calendar',
  'the-area',
  'banner-gallery',
  'banner-our-story',
  'banner-our-family',
  'banner-orchard',
  'banner-water',
  'banner-wildlife',
  'banner-maps',
  'banner-calendar',
  'banner-the-area',
  'banner-vault',
  'banner-owner-readme',
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ page: string }> },
): Promise<Response> {
  const { page } = await context.params;
  if (!ALLOWED_PAGES.has(page)) {
    return Response.json({ error: 'Unknown page' }, { status: 400 });
  }

  const row = await env.DB.prepare('SELECT content, updated_at FROM page_content WHERE page = ?')
    .bind(page)
    .first<{ content: string; updated_at: string }>();

  if (!row) {
    return Response.json({ content: null });
  }

  try {
    return Response.json({ content: JSON.parse(row.content), updated_at: row.updated_at });
  } catch {
    return Response.json({ content: null });
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ page: string }> },
): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { page } = await context.params;
  if (!ALLOWED_PAGES.has(page)) {
    return Response.json({ error: 'Unknown page' }, { status: 400 });
  }

  let body: { content?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.content === undefined || body.content === null || typeof body.content !== 'object') {
    return Response.json({ error: 'content object is required' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  const serialized = JSON.stringify(body.content);

  await env.DB.prepare(
    `INSERT INTO page_content (id, page, content, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(page) DO UPDATE SET
       content = excluded.content,
       updated_at = datetime('now')`,
  )
    .bind(id, page, serialized)
    .run();

  return Response.json({ ok: true, content: body.content });
}
