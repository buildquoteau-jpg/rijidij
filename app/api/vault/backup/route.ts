import { env } from 'cloudflare:workers';
import config from '@/config';
import { requireOwner } from '@/lib/server/auth';
import { buildZipArchive, type ZipEntryInput } from '@/lib/server/zip';

// Keep in-memory ZIP generation comfortably under the 128 MB Cloudflare Worker limit
const MAX_ZIP_BYTES = 45 * 1024 * 1024; // 45 MB

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'property'
  );
}

function sanitizeFilename(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[/\\:*?"<>|\r\n]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

export async function GET(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const format = (url.searchParams.get('format') || 'zip').toLowerCase();
  const includePhotos = url.searchParams.get('includePhotos') === '1';

  const [
    pageContent,
    boreReadings,
    harvestRecords,
    sightings,
    timelineEvents,
    calendarEvents,
    photos,
    vaultItems,
    equipment,
    contacts,
    agentMemories,
  ] = await Promise.all([
    env.DB.prepare('SELECT page, content, updated_at FROM page_content ORDER BY page').all(),
    env.DB.prepare('SELECT * FROM bore_readings ORDER BY year DESC, created_at DESC').all(),
    env.DB.prepare('SELECT * FROM harvest_records ORDER BY year DESC, created_at DESC').all(),
    env.DB.prepare('SELECT * FROM sightings ORDER BY date DESC, created_at DESC').all(),
    env.DB.prepare('SELECT * FROM timeline_events ORDER BY year ASC, created_at ASC').all(),
    env.DB.prepare('SELECT * FROM calendar_events ORDER BY date ASC').all(),
    env.DB.prepare('SELECT * FROM photos ORDER BY photo_date DESC, created_at DESC').all(),
    env.DB.prepare('SELECT * FROM vault_items ORDER BY created_at DESC').all(),
    env.DB.prepare('SELECT * FROM equipment ORDER BY created_at DESC').all(),
    env.DB.prepare('SELECT * FROM contacts ORDER BY created_at DESC').all(),
    env.DB.prepare('SELECT * FROM agent_memories ORDER BY created_at DESC').all(),
  ]);

  const exportedAt = new Date().toISOString();
  const dateStamp = exportedAt.split('T')[0];
  const propertySlug = slugify(config.propertyName);

  const backupPayload = {
    propertyName: config.propertyName,
    exportedAt,
    formatVersion: 1,
    tables: {
      page_content: pageContent.results,
      bore_readings: boreReadings.results,
      harvest_records: harvestRecords.results,
      sightings: sightings.results,
      timeline_events: timelineEvents.results,
      calendar_events: calendarEvents.results,
      photos: photos.results,
      vault_items: vaultItems.results,
      equipment: equipment.results,
      contacts: contacts.results,
      agent_memories: agentMemories.results,
    },
  };

  if (format === 'json') {
    return new Response(JSON.stringify(backupPayload, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${propertySlug}-records-${dateStamp}.json"`,
        'Cache-Control': 'private, no-store',
      },
    });
  }

  // Build ZIP archive containing records JSON + Vault documents (and optionally photos)
  const encoder = new TextEncoder();
  const entries: ZipEntryInput[] = [];
  const usedNames = new Set<string>();
  const skippedFiles: string[] = [];
  let runningBytes = 0;

  const uniqueName = (folder: string, base: string): string => {
    let candidate = `${folder}/${base}`;
    let counter = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      const dot = base.lastIndexOf('.');
      const nextBase =
        dot > 0 ? `${base.slice(0, dot)}-${counter}${base.slice(dot)}` : `${base}-${counter}`;
      candidate = `${folder}/${nextBase}`;
      counter++;
    }
    usedNames.add(candidate.toLowerCase());
    return candidate;
  };

  const jsonBytes = encoder.encode(JSON.stringify(backupPayload, null, 2));
  entries.push({ name: 'property-records.json', data: jsonBytes });
  runningBytes += jsonBytes.length;

  // Include all Vault files (PDFs, quotes, invoices, titles, manuals, voice notes; photos optional)
  const seenR2Keys = new Set<string>();
  for (const raw of vaultItems.results as Array<{
    id: string;
    r2_key?: string | null;
    file_name?: string | null;
    title?: string | null;
    item_type?: string | null;
    mime_type?: string | null;
  }>) {
    if (!raw.r2_key || seenR2Keys.has(raw.r2_key)) continue;
    const isPhoto = Boolean(raw.mime_type?.startsWith('image/')) && raw.item_type === 'photo';
    if (isPhoto && !includePhotos) continue;

    seenR2Keys.add(raw.r2_key);
    const obj = await env.PHOTOS.get(raw.r2_key);
    if (!obj) continue;

    if (runningBytes + obj.size > MAX_ZIP_BYTES) {
      skippedFiles.push(`${raw.file_name || raw.title || raw.id} (${(obj.size / (1024 * 1024)).toFixed(1)} MB)`);
      continue;
    }

    const bytes = new Uint8Array(await obj.arrayBuffer());
    const extFromKey = raw.r2_key.includes('.') ? raw.r2_key.slice(raw.r2_key.lastIndexOf('.')) : '';
    const fallbackName = `${sanitizeFilename(raw.title || raw.id, raw.id)}${extFromKey}`;
    const finalBase = sanitizeFilename(raw.file_name || fallbackName, fallbackName);
    const folder = isPhoto ? 'photos' : 'documents';
    entries.push({ name: uniqueName(folder, finalBase), data: bytes });
    runningBytes += bytes.length;
  }

  // Optionally also bundle gallery / orchard / map photos stored directly in `photos`
  if (includePhotos) {
    for (const raw of photos.results as Array<{
      id: string;
      r2_key?: string | null;
      caption?: string | null;
      page?: string | null;
    }>) {
      if (!raw.r2_key || seenR2Keys.has(raw.r2_key)) continue;
      seenR2Keys.add(raw.r2_key);
      const obj = await env.PHOTOS.get(raw.r2_key);
      if (!obj) continue;

      if (runningBytes + obj.size > MAX_ZIP_BYTES) {
        skippedFiles.push(`photo:${raw.caption || raw.id} (${(obj.size / (1024 * 1024)).toFixed(1)} MB)`);
        continue;
      }

      const bytes = new Uint8Array(await obj.arrayBuffer());
      const extFromKey = raw.r2_key.includes('.') ? raw.r2_key.slice(raw.r2_key.lastIndexOf('.')) : '.jpg';
      const base = sanitizeFilename(
        `${raw.page || 'gallery'}-${raw.caption || raw.id}${extFromKey}`,
        `${raw.id}${extFromKey}`,
      );
      entries.push({ name: uniqueName('photos', base), data: bytes });
      runningBytes += bytes.length;
    }
  }

  const readmeLines = [
    `${config.propertyName} — Owner Vault Backup`,
    `Exported: ${exportedAt}`,
    ``,
    `What is inside this archive:`,
    `- property-records.json : Full copy of all bore logs, harvest records, wildlife sightings,`,
    `  stories/timeline, calendar reminders, equipment register, tradies/contacts, and agent memory.`,
    `- documents/            : Your uploaded PDFs, Certificates of Title, quotes, invoices & manuals.`,
    ...(includePhotos ? [`- photos/               : Your uploaded property & gallery photos.`] : []),
    ``,
    ...(skippedFiles.length > 0
      ? [
          `Note: To keep browser downloads fast (45 MB cap), the following large files were skipped`,
          `and can be downloaded individually from /vault or synced directly from Cloudflare R2:`,
          ...skippedFiles.map((s) => `  - ${s}`),
        ]
      : [`All eligible files were included in this backup.`]),
  ];

  entries.unshift({
    name: 'README-BACKUP.txt',
    data: encoder.encode(readmeLines.join('\n') + '\n'),
  });

  const zipBytes = buildZipArchive(entries);

  return new Response(zipBytes, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${propertySlug}-vault-backup-${dateStamp}.zip"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
