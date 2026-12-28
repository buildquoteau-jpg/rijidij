import { env } from 'cloudflare:workers';
import { getOwnerFromRequest, requireOwner } from '@/lib/server/auth';

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};
const ALLOWED_PAGES = new Set(['gallery', 'orchard', 'home', 'maps', 'banner']);

interface PhotoRow {
  id: string;
  r2_key: string;
  content_type: string;
  caption: string | null;
  photo_date: string | null;
  category: string | null;
  page: string;
  is_private: number;
  created_at: string;
}

function serializePhoto(row: PhotoRow) {
  return {
    id: row.id,
    url: `/api/photos/${row.id}`,
    caption: row.caption ?? '',
    photo_date: row.photo_date ?? '',
    category: row.category ?? '',
    page: row.page,
    is_private: Boolean(row.is_private),
  };
}

export async function GET(request: Request): Promise<Response> {
  const owner = await getOwnerFromRequest(request);
  const url = new URL(request.url);
  const page = url.searchParams.get('page');

  if (page && !ALLOWED_PAGES.has(page)) {
    return Response.json({ error: 'Invalid page filter' }, { status: 400 });
  }

  let stmt;
  if (page && owner) {
    stmt = env.DB.prepare(
      'SELECT * FROM photos WHERE page = ? ORDER BY photo_date DESC, created_at DESC',
    ).bind(page);
  } else if (page) {
    stmt = env.DB.prepare(
      'SELECT * FROM photos WHERE page = ? AND is_private = 0 ORDER BY photo_date DESC, created_at DESC',
    ).bind(page);
  } else if (owner) {
    stmt = env.DB.prepare('SELECT * FROM photos ORDER BY photo_date DESC, created_at DESC');
  } else {
    stmt = env.DB.prepare(
      'SELECT * FROM photos WHERE is_private = 0 ORDER BY photo_date DESC, created_at DESC',
    );
  }

  const { results } = await stmt.all<PhotoRow>();
  return Response.json(
    { data: results.map(serializePhoto) },
    { headers: { 'Cache-Control': owner ? 'private, no-store' : 'no-store' } },
  );
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: 'Expected multipart form data' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ error: 'Image file is required' }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return Response.json({ error: 'Image must be 15 MB or smaller' }, { status: 413 });
  }

  const ext = ALLOWED_MIME_TYPES[file.type];
  if (!ext) {
    return Response.json(
      { error: 'Unsupported image format. Please upload JPEG, PNG, WebP, GIF, or AVIF.' },
      { status: 400 },
    );
  }

  const pageRaw = formData.get('page');
  const page = typeof pageRaw === 'string' && ALLOWED_PAGES.has(pageRaw) ? pageRaw : 'gallery';
  const captionRaw = formData.get('caption');
  const caption =
    typeof captionRaw === 'string' && captionRaw.trim() ? captionRaw.trim() : file.name;
  const dateRaw = formData.get('photo_date');
  const photoDate =
    typeof dateRaw === 'string' && dateRaw.trim()
      ? dateRaw.trim()
      : new Date().toISOString().split('T')[0];
  const categoryRaw = formData.get('category');
  const category =
    typeof categoryRaw === 'string' && categoryRaw.trim() ? categoryRaw.trim() : page;
  const isPrivate = formData.get('is_private') === 'true';

  const id = crypto.randomUUID();
  const r2Key = `${page}/${id}.${ext}`;

  await env.PHOTOS.put(r2Key, file.stream(), {
    httpMetadata: {
      contentType: file.type,
    },
    customMetadata: {
      page,
      isPrivate: isPrivate ? '1' : '0',
    },
  });

  try {
    await env.DB.prepare(
      `INSERT INTO photos (id, r2_key, content_type, caption, photo_date, category, page, is_private)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, r2Key, file.type, caption, photoDate, category, page, isPrivate ? 1 : 0)
      .run();
  } catch (err) {
    // Clean up orphaned R2 object if D1 insert fails
    await env.PHOTOS.delete(r2Key);
    throw err;
  }

  return Response.json(
    {
      data: {
        id,
        url: `/api/photos/${id}`,
        caption,
        photo_date: photoDate,
        category,
        page,
        is_private: isPrivate,
      },
    },
    { status: 201 },
  );
}
