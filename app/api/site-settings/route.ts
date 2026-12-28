import { env } from 'cloudflare:workers';
import config from '@/config';
import { requireOwner } from '@/lib/server/auth';

export type PageKey = keyof typeof config.pages;

export interface SiteSettingsPayload {
  propertyName: string;
  tagline: string;
  location: {
    lat: number;
    lng: number;
    region: string;
    showCoordinates: boolean;
  };
  enabledPages: Record<PageKey, boolean>;
}

const SITE_SETTINGS_PAGE_KEY = 'site-settings';

function defaultSettings(): SiteSettingsPayload {
  const enabledPages = {} as Record<PageKey, boolean>;
  for (const key of Object.keys(config.pages) as PageKey[]) {
    enabledPages[key] = Boolean(config.pages[key].enabled);
  }
  return {
    propertyName: config.propertyName,
    tagline: config.tagline,
    location: {
      lat: config.location.lat,
      lng: config.location.lng,
      region: config.location.region,
      showCoordinates: true,
    },
    enabledPages,
  };
}

function mergeSettings(raw: unknown): SiteSettingsPayload {
  const base = defaultSettings();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.propertyName === 'string' && obj.propertyName.trim()) {
    base.propertyName = obj.propertyName.trim().slice(0, 80);
  }
  if (typeof obj.tagline === 'string') {
    base.tagline = obj.tagline.trim().slice(0, 160);
  }
  if (obj.location && typeof obj.location === 'object') {
    const loc = obj.location as Record<string, unknown>;
    if (typeof loc.lat === 'number' && Number.isFinite(loc.lat) && loc.lat >= -90 && loc.lat <= 90) {
      base.location.lat = loc.lat;
    }
    if (typeof loc.lng === 'number' && Number.isFinite(loc.lng) && loc.lng >= -180 && loc.lng <= 180) {
      base.location.lng = loc.lng;
    }
    if (typeof loc.region === 'string' && loc.region.trim()) {
      base.location.region = loc.region.trim().slice(0, 80);
    }
    if (typeof loc.showCoordinates === 'boolean') {
      base.location.showCoordinates = loc.showCoordinates;
    }
  }
  if (obj.enabledPages && typeof obj.enabledPages === 'object') {
    const ep = obj.enabledPages as Record<string, unknown>;
    for (const key of Object.keys(config.pages) as PageKey[]) {
      if (typeof ep[key] === 'boolean') {
        base.enabledPages[key] = ep[key] as boolean;
      }
    }
  }
  return base;
}

export async function GET(): Promise<Response> {
  const row = await env.DB.prepare('SELECT content FROM page_content WHERE page = ?')
    .bind(SITE_SETTINGS_PAGE_KEY)
    .first<{ content: string }>();

  let parsed: unknown = null;
  if (row?.content) {
    try {
      parsed = JSON.parse(row.content);
    } catch {
      parsed = null;
    }
  }

  return Response.json(
    { data: mergeSettings(parsed) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const sanitized = mergeSettings(body);
  const serialized = JSON.stringify(sanitized);

  await env.DB.prepare(
    `INSERT INTO page_content (id, page, content, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(page) DO UPDATE SET
       content = excluded.content,
       updated_at = datetime('now')`,
  )
    .bind('site-settings-singleton', SITE_SETTINGS_PAGE_KEY, serialized)
    .run();

  return Response.json({ ok: true, data: sanitized });
}
