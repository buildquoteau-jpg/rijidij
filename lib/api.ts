// 📋 TEMPLATE — Client API helpers for Cloudflare Worker routes (D1 + R2)

export interface PhotoRecord {
  id: string;
  url: string;
  caption: string;
  photo_date: string;
  category: string;
  page: string;
  is_private: boolean;
}

export interface HomePageContent {
  heroUrl?: string | null;
  heroCaption?: string;
  heroPosX?: number;
  heroPosY?: number;
  heroZoom?: number;
}

async function parseJson<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function apiGet<T>(path: string): Promise<T | null> {
  const res = await fetch(path, { credentials: 'same-origin' });
  if (!res.ok) return null;
  const body = await parseJson<{ data?: T }>(res);
  return body?.data ?? null;
}

export async function apiPost<T>(path: string, payload: unknown): Promise<{ ok: boolean; data?: T; error?: string }> {
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await parseJson<{ data?: T; error?: string }>(res);
  if (!res.ok) {
    return { ok: false, error: body?.error ?? 'Request failed' };
  }
  return { ok: true, data: body?.data };
}

export async function getPageContent<T>(page: string): Promise<T | null> {
  const res = await fetch(`/api/page-content/${encodeURIComponent(page)}`, {
    credentials: 'same-origin',
  });
  if (!res.ok) return null;
  const body = await parseJson<{ content?: T | null }>(res);
  return body?.content ?? null;
}

export async function savePageContent<T>(page: string, content: T): Promise<boolean> {
  const res = await fetch(`/api/page-content/${encodeURIComponent(page)}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  return res.ok;
}

export async function listPhotos(page: string): Promise<PhotoRecord[]> {
  const res = await fetch(`/api/photos?page=${encodeURIComponent(page)}`, {
    credentials: 'same-origin',
  });
  if (!res.ok) return [];
  const body = await parseJson<{ data?: PhotoRecord[] }>(res);
  return body?.data ?? [];
}

export async function uploadPhotoFile(params: {
  file: File;
  page: string;
  caption?: string;
  photo_date?: string;
  category?: string;
  is_private?: boolean;
}): Promise<PhotoRecord | null> {
  const form = new FormData();
  form.append('file', params.file);
  form.append('page', params.page);
  if (params.caption) form.append('caption', params.caption);
  if (params.photo_date) form.append('photo_date', params.photo_date);
  if (params.category) form.append('category', params.category);
  form.append('is_private', params.is_private ? 'true' : 'false');

  const res = await fetch('/api/photos', {
    method: 'POST',
    credentials: 'same-origin',
    body: form,
  });
  if (!res.ok) return null;
  const body = await parseJson<{ data?: PhotoRecord }>(res);
  return body?.data ?? null;
}
