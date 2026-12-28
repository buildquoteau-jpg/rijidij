import { env } from 'cloudflare:workers';
import { getOwnerFromRequest } from '@/lib/server/auth';

export interface TilePreview {
  imageUrl: string;
  posX?: number;
  posY?: number;
  zoom?: number;
}

const BANNER_TO_TILE: Record<string, { tileKey: string; isPrivate: boolean }> = {
  'banner-gallery': { tileKey: 'gallery', isPrivate: false },
  'banner-our-story': { tileKey: 'theLand', isPrivate: false },
  'banner-our-family': { tileKey: 'ourFamily', isPrivate: false },
  'banner-orchard': { tileKey: 'orchard', isPrivate: false },
  'banner-water': { tileKey: 'water', isPrivate: false },
  'banner-wildlife': { tileKey: 'wildlife', isPrivate: false },
  'banner-maps': { tileKey: 'maps', isPrivate: true },
  'banner-calendar': { tileKey: 'calendar', isPrivate: true },
  'banner-the-area': { tileKey: 'theArea', isPrivate: false },
  'banner-vault': { tileKey: 'vault', isPrivate: true },
  'banner-owner-readme': { tileKey: 'ownerReadme', isPrivate: true },
};

export async function GET(request: Request): Promise<Response> {
  const owner = await getOwnerFromRequest(request);
  const isOwner = Boolean(owner);

  const previews: Record<string, TilePreview> = {};

  // 1. Custom page banners saved in page_content take top priority
  const { results: bannerRows } = await env.DB.prepare(
    "SELECT page, content FROM page_content WHERE page LIKE 'banner-%'",
  ).all<{ page: string; content: string }>();

  for (const row of bannerRows) {
    const mapping = BANNER_TO_TILE[row.page];
    if (!mapping) continue;
    if (mapping.isPrivate && !isOwner) continue;
    try {
      const parsed = JSON.parse(row.content) as {
        imageUrl?: string | null;
        posX?: number;
        posY?: number;
        zoom?: number;
      };
      if (parsed?.imageUrl) {
        previews[mapping.tileKey] = {
          imageUrl: parsed.imageUrl,
          posX: typeof parsed.posX === 'number' ? parsed.posX : 50,
          posY: typeof parsed.posY === 'number' ? parsed.posY : 50,
          zoom: typeof parsed.zoom === 'number' ? parsed.zoom : 100,
        };
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  // 2. Fallback to each page's own photos (strictly respecting privacy!)
  const privacyClause = isOwner ? '' : 'AND is_private = 0';
  const { results: photoRows } = await env.DB.prepare(
    `SELECT id, page, category, photo_date FROM photos
     WHERE page != 'banner' AND page != 'home' ${privacyClause}
     ORDER BY photo_date DESC, created_at DESC LIMIT 100`,
  ).all<{ id: string; page: string; category: string | null; photo_date: string | null }>();

  const pickPhoto = (predicate: (p: { id: string; page: string; category: string | null }) => boolean) => {
    const found = photoRows.find(predicate);
    return found ? { imageUrl: `/api/photos/${found.id}`, posX: 50, posY: 50, zoom: 100 } : null;
  };

  // Prefer the earliest iconic timeline photo for The Land (e.g. 1985 where it all began)
  if (!previews.theLand) {
    const timelineRow = await env.DB.prepare(
      `SELECT t.photo_id FROM timeline_events t
       JOIN photos p ON p.id = t.photo_id
       WHERE t.photo_id IS NOT NULL ${isOwner ? '' : 'AND p.is_private = 0'}
       ORDER BY t.year ASC LIMIT 1`,
    ).first<{ photo_id: string }>();
    if (timelineRow?.photo_id) {
      previews.theLand = { imageUrl: `/api/photos/${timelineRow.photo_id}`, posX: 50, posY: 50, zoom: 100 };
    }
  }

  if (!previews.gallery) {
    // Pick a different photo from The Land if possible so the montage feels varied
    const landUrl = previews.theLand?.imageUrl;
    const p =
      pickPhoto((r) => r.page === 'gallery' && `/api/photos/${r.id}` !== landUrl) ||
      pickPhoto((r) => r.page === 'gallery');
    if (p) previews.gallery = p;
  }

  if (!previews.orchard) {
    const p = pickPhoto((r) => r.page === 'orchard' || r.category === 'orchard');
    if (p) previews.orchard = p;
  }

  if (!previews.water) {
    const p = pickPhoto((r) => r.category === 'water');
    if (p) previews.water = p;
  }

  if (!previews.wildlife) {
    const p = pickPhoto((r) => r.category === 'wildlife');
    if (p) previews.wildlife = p;
  }

  if (!previews.maps && isOwner) {
    const p = pickPhoto((r) => r.page === 'maps' || r.category === 'maps');
    if (p) previews.maps = p;
  }

  return Response.json(
    { data: previews },
    { headers: { 'Cache-Control': isOwner ? 'private, no-store' : 'public, max-age=60' } },
  );
}
