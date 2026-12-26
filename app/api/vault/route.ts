import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

interface VaultItemRow {
  id: string;
  r2_key: string | null;
  mime_type: string | null;
  file_name: string | null;
  item_type: string;
  domain: string;
  target_page: string;
  title: string;
  summary: string | null;
  raw_text: string | null;
  extracted_json: string | null;
  photo_id: string | null;
  is_private: number;
  status: string;
  created_at: string;
}

export async function GET(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const domain = url.searchParams.get('domain');
  const itemType = url.searchParams.get('type');
  const q = url.searchParams.get('q')?.trim().toLowerCase();

  const clauses: string[] = [];
  const binds: string[] = [];

  if (domain && domain !== 'all') {
    clauses.push('domain = ?');
    binds.push(domain);
  }
  if (itemType && itemType !== 'all') {
    clauses.push('item_type = ?');
    binds.push(itemType);
  }
  if (q) {
    clauses.push('(lower(title) LIKE ? OR lower(coalesce(summary, \'\')) LIKE ? OR lower(coalesce(raw_text, \'\')) LIKE ?)');
    const pattern = `%${q}%`;
    binds.push(pattern, pattern, pattern);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const query = `SELECT * FROM vault_items ${where} ORDER BY created_at DESC LIMIT 100`;
  const { results } = await env.DB.prepare(query)
    .bind(...binds)
    .all<VaultItemRow>();

  const data = results.map((row) => ({
    id: row.id,
    file_url: row.r2_key ? `/api/vault/${row.id}?file=1` : null,
    mime_type: row.mime_type,
    file_name: row.file_name,
    item_type: row.item_type,
    domain: row.domain,
    target_page: row.target_page,
    title: row.title,
    summary: row.summary,
    raw_text: row.raw_text,
    extracted: row.extracted_json ? JSON.parse(row.extracted_json) : null,
    photo_id: row.photo_id,
    is_private: Boolean(row.is_private),
    status: row.status,
    created_at: row.created_at,
  }));

  return Response.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } });
}
