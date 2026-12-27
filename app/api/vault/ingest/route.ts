import { env } from 'cloudflare:workers';
import { requireOwnerOrVaultToken } from '@/lib/server/auth';
import {
  classifyVaultCapture,
  transcribeAudioWithWorkersAi,
  type VaultClassification,
} from '@/lib/server/ai';

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
};

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwnerOrVaultToken(request);
  if (auth.response) return auth.response;

  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  let text = '';
  let hintTitle = '';
  let hintDomain = '';
  let file: File | null = null;

  if (contentType.includes('multipart/form-data')) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return Response.json({ error: 'Invalid multipart form data' }, { status: 400 });
    }
    const rawText = form.get('text');
    if (typeof rawText === 'string') text = rawText.trim();
    const rawTitle = form.get('title');
    if (typeof rawTitle === 'string') hintTitle = rawTitle.trim();
    const rawHint = form.get('hintDomain');
    if (typeof rawHint === 'string') hintDomain = rawHint.trim();
    const rawFile = form.get('file');
    if (rawFile instanceof File && rawFile.size > 0) {
      file = rawFile;
    }
  } else if (contentType.includes('application/json')) {
    let body: { text?: unknown; title?: unknown; hintDomain?: unknown };
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    if (typeof body.text === 'string') text = body.text.trim();
    if (typeof body.title === 'string') hintTitle = body.title.trim();
    if (typeof body.hintDomain === 'string') hintDomain = body.hintDomain.trim();
  } else {
    // Support direct file body uploads (e.g. Apple Shortcuts "Request Body: File")
    const rawMime = contentType.split(';')[0].trim() || 'application/octet-stream';
    const rawBuffer = await request.arrayBuffer();
    if (rawBuffer.byteLength > 0) {
      const ext = MIME_TO_EXT[rawMime] || 'bin';
      const headerName = request.headers.get('x-file-name')?.trim();
      const uploadName = headerName || `shared-file.${ext}`;
      file = new File([rawBuffer], uploadName, { type: rawMime });
      const headerText = request.headers.get('x-vault-note')?.trim();
      if (headerText) text = headerText;
    }
  }

  if (!file && !text) {
    return Response.json({ error: 'Please provide a note, voice recording, photo, or document.' }, { status: 400 });
  }

  if (file && file.size > MAX_UPLOAD_BYTES) {
    return Response.json({ error: 'File must be 20 MB or smaller.' }, { status: 413 });
  }

  let fileBytes: Uint8Array | undefined;
  let r2Key: string | null = null;
  let mimeType: string | null = null;
  let fileName: string | null = null;
  let isVoice = false;
  let transcript: string | null = null;

  if (file) {
    mimeType = file.type || 'application/octet-stream';
    fileName = file.name || 'upload';
    const ext = MIME_TO_EXT[mimeType] || fileName.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    fileBytes = new Uint8Array(await file.arrayBuffer());

    // Tier 1 Cloudflare Workers AI Whisper transcription for voice notes
    if (mimeType.startsWith('audio/')) {
      isVoice = true;
      transcript = await transcribeAudioWithWorkersAi(fileBytes);
      if (transcript) {
        text = text ? `${text}\n${transcript}` : transcript;
      }
    }

    const storageId = crypto.randomUUID();
    r2Key = `vault/${storageId}.${ext}`;
    await env.PHOTOS.put(r2Key, fileBytes, {
      httpMetadata: { contentType: mimeType },
      customMetadata: { originalName: fileName },
    });
  }

  const { classification, engine } = await classifyVaultCapture({
    text: text || undefined,
    hintTitle: hintTitle || undefined,
    fileBytes: fileBytes && mimeType && !mimeType.startsWith('audio/') ? fileBytes : undefined,
    mimeType: mimeType ?? undefined,
    fileName: fileName ?? undefined,
    hintDomain: hintDomain || undefined,
    isVoice,
  });

  const vaultId = crypto.randomUUID();
  const routedTo: string[] = [];
  let photoId: string | null = null;

  const isImage = Boolean(mimeType?.startsWith('image/'));
  const photoTargetPages = new Set(['orchard', 'gallery', 'maps', 'our-story']);

  // 1. If it's an image routed to a photo-capable page, register it in `photos` pointing to the same R2 object
  if (isImage && r2Key && photoTargetPages.has(classification.target_page)) {
    photoId = crypto.randomUUID();
    const photoPage =
      classification.target_page === 'our-story' ? 'gallery' : classification.target_page;
    await env.DB.prepare(
      `INSERT INTO photos (id, r2_key, content_type, caption, photo_date, category, page, is_private)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        photoId,
        r2Key,
        mimeType || 'image/jpeg',
        classification.title,
        classification.photo_date || new Date().toISOString().split('T')[0],
        classification.domain,
        photoPage,
        classification.is_private ? 1 : 0,
      )
      .run();
    routedTo.push(`/${classification.target_page} photo`);
  }

  // 2. Save the master vault item in `vault_items`
  await env.DB.prepare(
    `INSERT INTO vault_items (
       id, r2_key, mime_type, file_name, item_type, domain, target_page,
       title, summary, raw_text, extracted_json, photo_id, is_private, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'filed')`,
  )
    .bind(
      vaultId,
      r2Key,
      mimeType,
      fileName,
      classification.item_type,
      classification.domain,
      classification.target_page,
      classification.title,
      classification.summary,
      text || null,
      classification.extracted ? JSON.stringify(classification.extracted) : null,
      photoId,
      classification.is_private ? 1 : 0,
    )
    .run();

  // 3. Route structured extractions to their respective property tables
  const ext: VaultClassification['extracted'] = classification.extracted;

  if (ext?.bore_reading && ext.bore_reading.depth) {
    await env.DB.prepare(
      'INSERT INTO bore_readings (id, year, month, depth, note) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(
        crypto.randomUUID(),
        ext.bore_reading.year || new Date().getFullYear(),
        ext.bore_reading.month || 'Jan',
        String(ext.bore_reading.depth),
        ext.bore_reading.note || classification.summary,
      )
      .run();
    routedTo.push('/water bore reading');
  }

  if (ext?.harvest && ext.harvest.produce) {
    await env.DB.prepare(
      'INSERT INTO harvest_records (id, year, month, produce, note) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(
        crypto.randomUUID(),
        ext.harvest.year || new Date().getFullYear(),
        ext.harvest.month || 'Jan',
        ext.harvest.produce,
        ext.harvest.note || null,
      )
      .run();
    routedTo.push('/orchard harvest log');
  }

  if (ext?.sighting && ext.sighting.species) {
    await env.DB.prepare(
      'INSERT INTO sightings (id, date, species, note, threatened) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(
        crypto.randomUUID(),
        ext.sighting.date || new Date().toISOString().split('T')[0],
        ext.sighting.species,
        ext.sighting.note || null,
        ext.sighting.threatened ? 1 : 0,
      )
      .run();
    routedTo.push('/wildlife sighting');
  }

  if (ext?.timeline_event && ext.timeline_event.description) {
    await env.DB.prepare(
      'INSERT INTO timeline_events (id, chapter, year, description, significant, photo_id) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(
        crypto.randomUUID(),
        ext.timeline_event.chapter || 'current',
        ext.timeline_event.year || new Date().getFullYear(),
        ext.timeline_event.description,
        ext.timeline_event.significant ? 1 : 0,
        photoId,
      )
      .run();
    routedTo.push('/our-story timeline');
  }

  if (ext?.calendar_event && ext.calendar_event.title) {
    await env.DB.prepare(
      'INSERT INTO calendar_events (id, title, date, type, note) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(
        crypto.randomUUID(),
        ext.calendar_event.title,
        ext.calendar_event.date || new Date().toISOString().split('T')[0],
        ext.calendar_event.type || 'reminder',
        ext.calendar_event.note || null,
      )
      .run();
    routedTo.push('/calendar reminder');
  }

  if (ext?.contact && ext.contact.name) {
    await env.DB.prepare(
      `INSERT INTO contacts (id, domain, name, business, role, phone, email, notes, source_vault_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        ext.contact.domain || classification.domain,
        ext.contact.name,
        ext.contact.business || null,
        ext.contact.role || null,
        ext.contact.phone || null,
        ext.contact.email || null,
        ext.contact.notes || null,
        vaultId,
      )
      .run();
    routedTo.push('saved tradie/contact');
  }

  if (ext?.equipment && ext.equipment.name) {
    await env.DB.prepare(
      `INSERT INTO equipment (id, domain, name, brand_model, purchased_from, purchase_date, warranty_until, manual_vault_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        ext.equipment.domain || classification.domain,
        ext.equipment.name,
        ext.equipment.brand_model || null,
        ext.equipment.purchased_from || null,
        ext.equipment.purchase_date || null,
        ext.equipment.warranty_until || null,
        vaultId,
        ext.equipment.notes || null,
      )
      .run();
    routedTo.push('equipment register');
  }

  for (const mem of ext?.memories ?? []) {
    if (!mem.fact || mem.fact.trim().length < 4) continue;
    await env.DB.prepare(
      'INSERT INTO agent_memories (id, domain, category, fact, source_vault_id) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(
        crypto.randomUUID(),
        mem.domain || classification.domain,
        mem.category || 'fact',
        mem.fact.trim(),
        vaultId,
      )
      .run();
    routedTo.push('agent memory');
  }

  if (routedTo.length === 0) {
    routedTo.push(`/${classification.target_page}`);
  }

  return Response.json(
    {
      data: {
        id: vaultId,
        photo_id: photoId,
        file_url: r2Key ? `/api/vault/${vaultId}?file=1` : null,
        transcript,
        classification,
        routedTo: Array.from(new Set(routedTo)),
        engine,
      },
    },
    { status: 201 },
  );
}
