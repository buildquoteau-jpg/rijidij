import { POST as ingestPost } from '../ingest/route';

/**
 * Receives native Android Chrome PWA Share Target POSTs (multipart/form-data
 * containing PDFs, photos, audio, or text shared from Gmail, Photos, WhatsApp, etc.),
 * files them into the Owner Vault, and redirects back to /vault/share with confirmation.
 */
export async function POST(request: Request): Promise<Response> {
  const origin = new URL(request.url).origin;
  let incoming: FormData;
  try {
    incoming = await request.formData();
  } catch {
    return Response.redirect(`${origin}/vault/share?error=invalid`, 303);
  }

  const parts = ['title', 'text', 'url']
    .map((key) => {
      const v = incoming.get(key);
      return typeof v === 'string' ? v.trim() : '';
    })
    .filter(Boolean);

  const forwardForm = new FormData();
  if (parts.length > 0) {
    forwardForm.append('text', parts.join(' — '));
  }

  const rawFile = incoming.get('file');
  if (rawFile instanceof File && rawFile.size > 0) {
    forwardForm.append('file', rawFile);
  }

  const headers = new Headers();
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const auth = request.headers.get('authorization');
  if (auth) headers.set('authorization', auth);

  const ingestReq = new Request(`${origin}/api/vault/ingest`, {
    method: 'POST',
    headers,
    body: forwardForm,
  });

  const ingestRes = await ingestPost(ingestReq);
  if (ingestRes.status === 401) {
    return Response.redirect(`${origin}/vault/share?error=login`, 303);
  }

  if (!ingestRes.ok) {
    return Response.redirect(`${origin}/vault/share?error=failed`, 303);
  }

  const body = (await ingestRes.json().catch(() => ({}))) as {
    data?: { classification?: { title?: string }; routedTo?: string[] };
  };
  const savedTitle = body.data?.classification?.title ?? 'Shared item';
  const routed = (body.data?.routedTo ?? ['/vault']).join(', ');

  const qs = new URLSearchParams({
    saved: savedTitle,
    routed,
  });
  return Response.redirect(`${origin}/vault/share?${qs.toString()}`, 303);
}
