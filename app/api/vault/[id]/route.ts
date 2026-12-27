import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

interface VaultRow {
  id: string;
  r2_key: string | null;
  mime_type: string | null;
  file_name: string | null;
  photo_id: string | null;
  target_page: string;
  domain: string;
  title: string;
  summary: string | null;
  is_private: number;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const row = await env.DB.prepare('SELECT * FROM vault_items WHERE id = ?')
    .bind(id)
    .first<VaultRow>();
  if (!row) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const url = new URL(request.url);
  if (url.searchParams.get('file') === '1') {
    if (!row.r2_key) {
      return new Response('No file attached', { status: 404 });
    }
    const obj = await env.PHOTOS.get(row.r2_key);
    if (!obj) {
      return new Response('File not found in storage', { status: 404 });
    }
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', row.mime_type || 'application/octet-stream');
    }
    headers.set('Cache-Control', 'private, no-store');
    const isDownload = url.searchParams.get('download') === '1';
    const safeName = (row.file_name || `${row.title.replace(/[^a-z0-9._-]+/gi, '_')}`).replace(/"/g, '');
    headers.set(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`,
    );
    return new Response(obj.body, { headers });
  }

  return Response.json({ data: { ...row, is_private: Boolean(row.is_private) } });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const existing = await env.DB.prepare('SELECT * FROM vault_items WHERE id = ?')
    .bind(id)
    .first<VaultRow>();
  if (!existing) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  let body: {
    title?: unknown;
    summary?: unknown;
    domain?: unknown;
    target_page?: unknown;
    is_private?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title;
  const summary = typeof body.summary === 'string' ? body.summary.trim() : existing.summary;
  const domain = typeof body.domain === 'string' && body.domain.trim() ? body.domain.trim() : existing.domain;
  const target_page =
    typeof body.target_page === 'string' && body.target_page.trim()
      ? body.target_page.trim()
      : existing.target_page;
  const isPrivate =
    typeof body.is_private === 'boolean' ? (body.is_private ? 1 : 0) : existing.is_private;

  let photoId = existing.photo_id;
  const isImage = Boolean(existing.mime_type?.startsWith('image/'));

  if (photoId) {
    const photoPage =
      target_page === 'orchard' || target_page === 'gallery' || target_page === 'maps'
        ? target_page
        : 'gallery';
    await env.DB.prepare(
      'UPDATE photos SET caption = ?, page = ?, is_private = ? WHERE id = ?',
    )
      .bind(title, photoPage, isPrivate, photoId)
      .run();
  } else if (
    isImage &&
    existing.r2_key &&
    (target_page === 'orchard' || target_page === 'gallery' || target_page === 'maps')
  ) {
    photoId = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO photos (id, r2_key, content_type, caption, photo_date, category, page, is_private)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        photoId,
        existing.r2_key,
        existing.mime_type || 'image/jpeg',
        title,
        new Date().toISOString().split('T')[0],
        domain,
        target_page,
        isPrivate,
      )
      .run();
  }

  await env.DB.prepare(
    `UPDATE vault_items
     SET title = ?, summary = ?, domain = ?, target_page = ?, is_private = ?, photo_id = ?, updated_at = datetime('now')
     WHERE id = ?`,
  )
    .bind(title, summary, domain, target_page, isPrivate, photoId, id)
    .run();

  return Response.json({
    ok: true,
    data: { id, title, summary, domain, target_page, is_private: Boolean(isPrivate), photo_id: photoId },
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const existing = await env.DB.prepare('SELECT r2_key, photo_id FROM vault_items WHERE id = ?')
    .bind(id)
    .first<{ r2_key: string | null; photo_id: string | null }>();
  if (!existing) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  if (existing.r2_key) {
    await env.PHOTOS.delete(existing.r2_key);
  }
  if (existing.photo_id) {
    await env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(existing.photo_id).run();
  }
  await env.DB.prepare('DELETE FROM agent_memories WHERE source_vault_id = ?').bind(id).run();
  await env.DB.prepare('DELETE FROM vault_items WHERE id = ?').bind(id).run();

  return Response.json({ ok: true });
}
