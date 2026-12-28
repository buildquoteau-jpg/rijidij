import { env } from 'cloudflare:workers';

export type VaultItemType =
  | 'photo'
  | 'quote'
  | 'invoice'
  | 'manual'
  | 'voice_note'
  | 'document'
  | 'note';

export type FarmDomain =
  | 'water'
  | 'orchard'
  | 'wildlife'
  | 'family'
  | 'land'
  | 'maps'
  | 'vault'
  | 'general';

export type TargetPage =
  | 'vault'
  | 'orchard'
  | 'gallery'
  | 'our-story'
  | 'water'
  | 'wildlife'
  | 'maps'
  | 'calendar';

export interface VaultClassification {
  item_type: VaultItemType;
  domain: FarmDomain;
  target_page: TargetPage;
  title: string;
  summary: string;
  photo_date?: string;
  is_private: boolean;
  extracted?: {
    vendor?: string;
    amount?: string;
    bore_reading?: { year: number; month: string; depth: string; note?: string };
    sighting?: { date: string; species: string; note?: string; threatened?: boolean };
    harvest?: { year: number; month: string; produce: string; note?: string };
    timeline_event?: { chapter: string; year: number; description: string; significant?: boolean };
    calendar_event?: { title: string; date: string; type: string; note?: string };
    contact?: {
      domain?: FarmDomain;
      name: string;
      business?: string;
      role?: string;
      phone?: string;
      email?: string;
      notes?: string;
    };
    equipment?: {
      domain?: FarmDomain;
      name: string;
      brand_model?: string;
      purchased_from?: string;
      purchase_date?: string;
      warranty_until?: string;
      notes?: string;
    };
    memories?: Array<{ domain?: FarmDomain; category?: string; fact: string }>;
  };
}

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function hasGeminiKey(): boolean {
  return typeof env.GEMINI_API_KEY === 'string' && env.GEMINI_API_KEY.trim().length > 10;
}

/**
 * Tier 2 AI: Call Gemini (optionally routed through Cloudflare AI Gateway).
 * Used for deep vision OCR on quotes/manuals and for Specialist Farm Agents.
 */
export async function callGemini(params: {
  systemInstruction: string;
  contents: GeminiContent[];
  responseMimeType?: 'application/json' | 'text/plain';
  temperature?: number;
}): Promise<string | null> {
  if (!hasGeminiKey()) return null;

  const model = (typeof env.GEMINI_MODEL === 'string' && env.GEMINI_MODEL.trim()) || 'gemini-3.5-flash-lite';
  const gateway = typeof env.AI_GATEWAY_URL === 'string' ? env.AI_GATEWAY_URL.trim().replace(/\/$/, '') : '';
  const baseUrl = gateway || 'https://generativelanguage.googleapis.com';
  const endpoint = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': env.GEMINI_API_KEY.trim(),
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: params.systemInstruction }],
      },
      contents: params.contents,
      generationConfig: {
        temperature: params.temperature ?? 0.3,
        ...(params.responseMimeType ? { responseMimeType: params.responseMimeType } : {}),
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    console.error(
      JSON.stringify({
        event: 'ai.gemini.error',
        status: response.status,
        detail: errText.slice(0, 300),
      }),
    );
    return null;
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  return text.trim() || null;
}

/**
 * Tier 1 AI (Cloudflare Workers AI): Fast, free-tier voice transcription with Whisper.
 */
export async function transcribeAudioWithWorkersAi(audioBytes: Uint8Array): Promise<string | null> {
  if (!env.AI) return null;
  try {
    const result = (await env.AI.run('@cf/openai/whisper', {
      audio: Array.from(audioBytes),
    })) as { text?: string };
    return result?.text?.trim() || null;
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'ai.whisper.error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return null;
  }
}

/**
 * Tier 1 AI (Cloudflare Workers AI): Fast, free-tier text classification & routing.
 */
async function classifyTextWithWorkersAi(prompt: string): Promise<string | null> {
  if (!env.AI) return null;
  try {
    const result = (await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [
        {
          role: 'system',
          content:
            'You are a structured JSON classifier for a rural acreage property vault in Southwest Western Australia. Always return valid JSON only, with no markdown fences.',
        },
        { role: 'user', content: prompt },
      ],
      max_tokens: 700,
    })) as { response?: string };
    return typeof result?.response === 'string' ? result.response.trim() : null;
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'ai.workers_classifier.error',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return null;
  }
}

function parseJsonLoose<T>(raw: string | null): T | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

const VALID_TYPES = new Set<VaultItemType>([
  'photo',
  'quote',
  'invoice',
  'manual',
  'voice_note',
  'document',
  'note',
]);
const VALID_DOMAINS = new Set<FarmDomain>([
  'water',
  'orchard',
  'wildlife',
  'family',
  'land',
  'maps',
  'vault',
  'general',
]);
const VALID_PAGES = new Set<TargetPage>([
  'vault',
  'orchard',
  'gallery',
  'our-story',
  'water',
  'wildlife',
  'maps',
  'calendar',
]);

function normalizeClassification(
  candidate: Partial<VaultClassification>,
  fallback: VaultClassification,
): VaultClassification {
  const item_type =
    candidate.item_type && VALID_TYPES.has(candidate.item_type)
      ? candidate.item_type
      : fallback.item_type;
  const domain =
    candidate.domain && VALID_DOMAINS.has(candidate.domain) ? candidate.domain : fallback.domain;
  const target_page =
    candidate.target_page && VALID_PAGES.has(candidate.target_page)
      ? candidate.target_page
      : fallback.target_page;

  // Quotes, invoices, manuals, maps, calendar, and vault documents are ALWAYS strictly private
  const forcePrivate =
    item_type === 'quote' ||
    item_type === 'invoice' ||
    item_type === 'manual' ||
    item_type === 'document' ||
    target_page === 'vault' ||
    target_page === 'maps' ||
    target_page === 'calendar';

  return {
    item_type,
    domain,
    target_page,
    title:
      typeof candidate.title === 'string' && candidate.title.trim()
        ? candidate.title.trim().slice(0, 140)
        : fallback.title,
    summary:
      typeof candidate.summary === 'string' && candidate.summary.trim()
        ? candidate.summary.trim().slice(0, 500)
        : fallback.summary,
    photo_date:
      typeof candidate.photo_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(candidate.photo_date)
        ? candidate.photo_date
        : fallback.photo_date,
    is_private: forcePrivate ? true : candidate.is_private ?? fallback.is_private,
    extracted: candidate.extracted ?? fallback.extracted,
  };
}

/**
 * Deterministic rule-based fallback classifier so local dev and offline tests
 * route quotes, orchard photos, family BBQ events, bore readings, and sightings accurately.
 */
function cleanDisplayText(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/-{3,}\s*Forwarded message\s*-{3,}/gi, ' ')
    .replace(/^Begin forwarded message:\s*$/gim, ' ')
    .replace(/^(?:From|Sent|Date|Subject|To|Cc|Reply-To):.*$/gim, ' ')
    .replace(/\[image:[\s\S]*?\]/gi, ' ')
    .replace(/<https?:\/\/[^>\s]+>/gi, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\*+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function heuristicClassify(input: {
  text?: string;
  hintTitle?: string;
  mimeType?: string;
  fileName?: string;
  hintDomain?: string;
  isVoice?: boolean;
}): VaultClassification {
  const today = new Date().toISOString().split('T')[0];
  const nowYear = new Date().getFullYear();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nowMonth = months[new Date().getMonth()];

  const cleanedText = cleanDisplayText(input.text);
  const firstCleanLine = (input.text ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !/^-+\s*Forwarded/i.test(l));
  const combined = `${input.hintTitle ?? ''} ${cleanedText} ${input.fileName ?? ''}`.toLowerCase();
  const isImage = Boolean(input.mimeType?.startsWith('image/'));
  const isPdf = input.mimeType === 'application/pdf';
  const wantsPublic = /\b(make public|public photo|share publicly)\b/i.test(combined);

  // Quotes, invoices, receipts, manuals, title deeds, shire notices -> Owner Vault backend (always private)
  if (
    isPdf ||
    /\b(quote|quotation|invoice|receipt|bill|warranty|manual|datasheet|spec|rates notice|certificate of title|title deed|landgate|settlement|insurance|shire|council)\b/i.test(
      combined,
    )
  ) {
    const isQuote = /\b(quote|quotation)\b/i.test(combined);
    const isInvoice = /\b(invoice|receipt|bill)\b/i.test(combined);
    const isManual = /\b(manual|datasheet|spec|instructions)\b/i.test(combined);
    const item_type: VaultItemType = isQuote
      ? 'quote'
      : isInvoice
        ? 'invoice'
        : isManual
          ? 'manual'
          : 'document';
    const domain: FarmDomain = /\b(tank|bore|pump|retic|sprinkler|irrigation|water|pipe|solenoid|valve)\b/i.test(combined)
      ? 'water'
      : /\b(orchard|tree|prun|fruit|mulch|fertilis)\b/i.test(combined)
        ? 'orchard'
        : 'vault';

    const amountMatch = combined.match(/\$[\d,]+(?:\.\d{2})?/);
    const phoneMatch = cleanedText.match(/(?:\+?61|0)[2-9]\d{2}[\s-]?\d{3}[\s-]?\d{3}/);
    const titleBase =
      input.hintTitle?.trim().slice(0, 100) ||
      (firstCleanLine ? cleanDisplayText(firstCleanLine).slice(0, 90) : '') ||
      input.fileName?.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() ||
      `Property ${item_type}`;
    const cleanSummary =
      cleanedText && cleanedText.toLowerCase() !== titleBase.toLowerCase()
        ? cleanedText.slice(0, 260)
        : `Stored private ${item_type} in Owner Vault (${domain}).`;
    const memoryFact =
      cleanedText && cleanedText.toLowerCase() !== titleBase.toLowerCase()
        ? `${titleBase} — ${cleanedText}`.slice(0, 220)
        : `${titleBase} (${item_type} stored in Owner Vault)`.slice(0, 220);

    return {
      item_type,
      domain,
      target_page: 'vault',
      title: titleBase,
      summary: cleanSummary,
      photo_date: today,
      is_private: true,
      extracted: {
        ...(amountMatch ? { amount: amountMatch[0] } : {}),
        ...(phoneMatch
          ? {
              contact: {
                domain,
                name: 'Saved Contact',
                phone: phoneMatch[0],
                notes: cleanSummary,
              },
            }
          : {}),
        memories: [{ domain, category: 'fact', fact: memoryFact }],
      },
    };
  }

  // Bore reading check (e.g. "bore is 11.4m" or "bore depth 9.8 metres")
  const boreMatch = combined.match(/bore[^\d]{0,25}(\d+(?:\.\d+)?)\s*(?:m|metre|meter)?/i);
  if (boreMatch && /\b(bore|depth|water level)\b/i.test(combined)) {
    return {
      item_type: input.isVoice ? 'voice_note' : isImage ? 'photo' : 'note',
      domain: 'water',
      target_page: 'water',
      title: `Bore reading ${boreMatch[1]}m (${nowMonth} ${nowYear})`,
      summary: input.text?.trim() || `Logged bore depth of ${boreMatch[1]}m.`,
      photo_date: today,
      is_private: !wantsPublic,
      extracted: {
        bore_reading: {
          year: nowYear,
          month: nowMonth,
          depth: boreMatch[1],
          note: input.text?.trim(),
        },
      },
    };
  }

  // Water / Reticulation / Pump notes & contacts
  if (/\b(bore|retic|reticulation|pump|sprinkler|solenoid|tank|irrigation|davey|grundfos|hunter)\b/i.test(combined)) {
    if (isImage && /\b(map|layout|zone|plan|diagram)\b/i.test(combined)) {
      return {
        item_type: 'photo',
        domain: 'maps',
        target_page: 'maps',
        title: input.text?.trim().slice(0, 80) || 'Irrigation / Property Map',
        summary: input.text?.trim() || 'Private map uploaded to Maps.',
        photo_date: today,
        is_private: true,
      };
    }
    return {
      item_type: input.isVoice ? 'voice_note' : isImage ? 'photo' : 'note',
      domain: 'water',
      target_page: 'vault',
      title: input.text?.trim().slice(0, 80) || 'Water & Reticulation Note',
      summary: input.text?.trim() || 'Saved to Owner Vault under Water & Reticulation.',
      photo_date: today,
      is_private: true,
      extracted: input.text?.trim()
        ? { memories: [{ domain: 'water', category: 'maintenance', fact: input.text.trim().slice(0, 240) }] }
        : undefined,
    };
  }

  // Orchard photos & harvest logs
  if (
    input.hintDomain === 'orchard' ||
    /\b(orchard|almond|citrus|orange|lemon|lime|plum|fig|olive|apple|pear|peach|avocado|blossom|harvest|prun|fruit tree)\b/i.test(
      combined,
    )
  ) {
    const isHarvest = /\b(harvest|picked|kg|kilos|buckets|basket)\b/i.test(combined);
    return {
      item_type: isImage ? 'photo' : input.isVoice ? 'voice_note' : 'note',
      domain: 'orchard',
      target_page: 'orchard',
      title: input.text?.trim().slice(0, 80) || 'Orchard Photo',
      summary: input.text?.trim() || 'Filed to the Orchard page.',
      photo_date: today,
      is_private: !wantsPublic,
      extracted: isHarvest && input.text?.trim()
        ? {
            harvest: {
              year: nowYear,
              month: nowMonth,
              produce: input.text.trim().slice(0, 80),
              note: input.text.trim(),
            },
          }
        : undefined,
    };
  }

  // Family / BBQ / Milestones -> Events Timeline (our-story)
  if (
    input.hintDomain === 'family' ||
    input.hintDomain === 'our-story' ||
    /\b(bbq|barbecue|family|birthday|christmas|easter|wedding|anniversary|gathering|milestone|built the|planted|visitors|lunch|dinner)\b/i.test(
      combined,
    )
  ) {
    const desc = input.text?.trim() || input.fileName?.replace(/\.[^.]+$/, '') || 'Property milestone';
    return {
      item_type: isImage ? 'photo' : input.isVoice ? 'voice_note' : 'note',
      domain: 'family',
      target_page: 'our-story',
      title: desc.slice(0, 80),
      summary: desc,
      photo_date: today,
      is_private: !wantsPublic,
      extracted: {
        timeline_event: {
          chapter: 'current',
          year: nowYear,
          description: desc,
          significant: /\b(wedding|anniversary|milestone|built|christmas|first)\b/i.test(combined),
        },
      },
    };
  }

  // Wildlife sightings
  if (
    input.hintDomain === 'wildlife' ||
    /\b(cockatoo|kangaroo|roo|quenda|possum|bandicoot|snake|dugite|tiger snake|kookaburra|wren|eagle|owl|bird|fox|rabbit|wildlife|sighting)\b/i.test(
      combined,
    )
  ) {
    const threatened = /\b(cockatoo|quenda|possum|ringtail|numbat|phascogale)\b/i.test(combined);
    return {
      item_type: isImage ? 'photo' : input.isVoice ? 'voice_note' : 'note',
      domain: 'wildlife',
      target_page: 'wildlife',
      title: input.text?.trim().slice(0, 80) || 'Wildlife Sighting',
      summary: input.text?.trim() || 'Logged to Wildlife sightings.',
      photo_date: today,
      is_private: !wantsPublic,
      extracted: {
        sighting: {
          date: today,
          species: input.text?.trim().slice(0, 80) || 'Wildlife sighting',
          note: input.text?.trim(),
          threatened,
        },
      },
    };
  }

  // Calendar reminders
  if (/\b(remind|reminder|firebreak|due|inspection|appointment|calendar|schedule)\b/i.test(combined)) {
    return {
      item_type: input.isVoice ? 'voice_note' : 'note',
      domain: 'vault',
      target_page: 'calendar',
      title: input.text?.trim().slice(0, 80) || 'Property Reminder',
      summary: input.text?.trim() || 'Added to private Calendar.',
      photo_date: today,
      is_private: true,
      extracted: {
        calendar_event: {
          title: input.text?.trim().slice(0, 80) || 'Property Reminder',
          date: today,
          type: /\bfirebreak\b/i.test(combined) ? 'firebreak' : /\brates\b/i.test(combined) ? 'rates' : 'reminder',
          note: input.text?.trim(),
        },
      },
    };
  }

  // Default: photos go to Gallery (private by default), notes go to Owner Vault
  return {
    item_type: isImage ? 'photo' : input.isVoice ? 'voice_note' : 'note',
    domain: isImage ? 'general' : 'vault',
    target_page: isImage ? 'gallery' : 'vault',
    title: input.text?.trim().slice(0, 80) || input.fileName || 'Property Vault Item',
    summary: input.text?.trim() || 'Saved safely to your Property Vault.',
    photo_date: today,
    is_private: !wantsPublic,
  };
}

/**
 * Hybrid Two-Tier Smart Router:
 * - Images/PDFs with GEMINI_API_KEY -> Gemini Vision OCR + structured extraction
 * - Text/Voice notes -> Workers AI (Tier 1 free) or Gemini
 * - Always safely falls back to deterministic rules when offline/local
 */
export async function classifyVaultCapture(input: {
  text?: string;
  hintTitle?: string;
  fileBytes?: Uint8Array;
  mimeType?: string;
  fileName?: string;
  hintDomain?: string;
  isVoice?: boolean;
}): Promise<{ classification: VaultClassification; engine: 'gemini' | 'workers-ai' | 'rules' }> {
  const fallback = heuristicClassify(input);
  const today = new Date().toISOString().split('T')[0];

  const systemPrompt = `You are the Smart Vault Archivist for a private rural acreage website in Southwest Western Australia (Today is ${today}).
Classify the owner's uploaded photo, document, quote, manual, or voice note and decide where it belongs.

Routing rules:
- Orchard photos (fruit trees, blossoms, citrus, harvests) -> target_page: "orchard", domain: "orchard"
- Family BBQs, gatherings, celebrations, property milestones -> target_page: "our-story", domain: "family", include extracted.timeline_event
- Quotes, invoices, receipts, manuals, warranties, tank/pump paperwork -> item_type: "quote"|"invoice"|"manual"|"document", target_page: "vault", is_private: true. Extract vendor, amount, contact (if phone/business visible), equipment (if pump/tank/controller model visible), and durable facts in memories.
- Bore depth measurements -> target_page: "water", domain: "water", include extracted.bore_reading
- Wildlife sightings -> target_page: "wildlife", domain: "wildlife", include extracted.sighting
- Property or irrigation maps -> target_page: "maps", domain: "maps", is_private: true
- Reminders / firebreak / rates deadlines -> target_page: "calendar", domain: "vault", is_private: true, include extracted.calendar_event
- General scenic property photos -> target_page: "gallery", domain: "general"

Privacy rule: Set is_private to true by default (rural property privacy first), ONLY set is_private to false if the owner explicitly wrote/said "public" or "make public". Quotes, invoices, manuals, maps, and calendar items MUST always be is_private: true.
Formatting rule: Keep "title" short and clean (under 80 chars). Keep "summary" to 1-2 clean plain-English sentences with NO forwarded email headers, NO URLs, and NO "[image: ...]" tags.

Return strict JSON matching:
{
  "item_type": "photo|quote|invoice|manual|voice_note|document|note",
  "domain": "water|orchard|wildlife|family|land|maps|vault|general",
  "target_page": "vault|orchard|gallery|our-story|water|wildlife|maps|calendar",
  "title": "short clear title",
  "summary": "1-2 sentence summary",
  "photo_date": "YYYY-MM-DD",
  "is_private": true,
  "extracted": {
    "vendor": "optional",
    "amount": "optional",
    "bore_reading": { "year": 2026, "month": "Dec", "depth": "11.2", "note": "" },
    "sighting": { "date": "YYYY-MM-DD", "species": "", "note": "", "threatened": false },
    "harvest": { "year": 2026, "month": "Dec", "produce": "", "note": "" },
    "timeline_event": { "chapter": "current", "year": 2026, "description": "", "significant": false },
    "calendar_event": { "title": "", "date": "YYYY-MM-DD", "type": "reminder|maintenance|firebreak|rates|visitor", "note": "" },
    "contact": { "domain": "water", "name": "", "business": "", "role": "", "phone": "", "email": "", "notes": "" },
    "equipment": { "domain": "water", "name": "", "brand_model": "", "purchased_from": "", "purchase_date": "", "warranty_until": "", "notes": "" },
    "memories": [{ "domain": "water", "category": "fact|maintenance|equipment_note|contact_note", "fact": "" }]
  }
}
Omit any keys inside extracted that do not apply.`;

  const userSummary = [
    input.hintTitle ? `Title/Subject: "${input.hintTitle}"` : null,
    input.text ? `Owner note/transcript: "${input.text}"` : null,
    input.fileName ? `Filename: ${input.fileName}` : null,
    input.mimeType ? `MIME type: ${input.mimeType}` : null,
    input.hintDomain ? `Current page hint: ${input.hintDomain}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const isVisualFile = Boolean(
    input.fileBytes &&
      input.mimeType &&
      (input.mimeType.startsWith('image/') || input.mimeType === 'application/pdf'),
  );

  // Use Tier 2 Gemini when inspecting photos/PDFs (vision OCR) or when Gemini is configured for rich extraction
  if (hasGeminiKey() && (isVisualFile || input.text)) {
    const parts: GeminiPart[] = [{ text: userSummary || 'Classify this uploaded property item.' }];
    if (isVisualFile && input.fileBytes && input.mimeType && input.fileBytes.byteLength <= 10 * 1024 * 1024) {
      parts.push({
        inlineData: {
          mimeType: input.mimeType,
          data: bytesToBase64(input.fileBytes),
        },
      });
    }
    const raw = await callGemini({
      systemInstruction: systemPrompt,
      contents: [{ role: 'user', parts }],
      responseMimeType: 'application/json',
      temperature: 0.1,
    });
    const parsed = parseJsonLoose<Partial<VaultClassification>>(raw);
    if (parsed) {
      return {
        classification: normalizeClassification(parsed, fallback),
        engine: 'gemini',
      };
    }
  }

  // Tier 1 Cloudflare Workers AI for simple text-only organisation
  if (userSummary) {
    const raw = await classifyTextWithWorkersAi(`${systemPrompt}\n\nInput:\n${userSummary}`);
    const parsed = parseJsonLoose<Partial<VaultClassification>>(raw);
    if (parsed) {
      return {
        classification: normalizeClassification(parsed, fallback),
        engine: 'workers-ai',
      };
    }
  }

  return { classification: fallback, engine: 'rules' };
}
