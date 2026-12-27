import { env } from 'cloudflare:workers';
import { getOwnerFromRequest, requireOwner } from '@/lib/server/auth';

interface PhotoMeta {
  id: string;
  r2_key: string;
  content_type: string;
  is_private: number;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;

  const meta = await env.DB.prepare(
    'SELECT id, r2_key, content_type, is_private FROM photos WHERE id = ?',
  )
    .bind(id)
    .first<PhotoMeta>();

  if (!meta) {
    return new Response('Not Found', { status: 404 });
  }

  if (meta.is_private) {
    const owner = await getOwnerFromRequest(request);
    if (!owner) {
      return new Response('Unauthorized', { status: 401 });
    }
  }

  const object = await env.PHOTOS.get(meta.r2_key);
  if (!object) {
    return new Response('Not Found', { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', meta.content_type || 'application/octet-stream');
  }
  headers.set('ETag', object.httpEtag);
  headers.set(
    'Cache-Control',
    meta.is_private ? 'private, no-store' : 'public, max-age=31536000, immutable',
  );

  return new Response(object.body, { headers });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const meta = await env.DB.prepare('SELECT id, r2_key FROM photos WHERE id = ?')
    .bind(id)
    .first<{ id: string; r2_key: string }>();

  if (!meta) {
    return Response.json({ error: 'Photo not found' }, { status: 404 });
  }

  await env.PHOTOS.delete(meta.r2_key);
  await env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(id).run();

  return Response.json({ ok: true });
}
