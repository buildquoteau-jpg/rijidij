import { env } from 'cloudflare:workers';
import config from '@/config';
import { callGemini, hasGeminiKey, type FarmDomain, type GeminiContent } from './ai';

export type AgentDomain =
  | 'water'
  | 'orchard'
  | 'wildlife'
  | 'our-story'
  | 'vault'
  | 'building'
  | 'machinery';

export interface AgentProfile {
  domain: AgentDomain;
  name: string;
  emoji: string;
  tagline: string;
  suggestions: string[];
  expertisePrompt: string;
}

const agentNames: Partial<Record<AgentDomain, string>> =
  (config as { agents?: Partial<Record<AgentDomain, string>> }).agents ?? {};

const crewName = (domain: AgentDomain, fallback: string) => agentNames[domain] || fallback;

export const AGENT_PROFILES: Record<AgentDomain, AgentProfile> = {
  water: {
    domain: 'water',
    name: `${crewName('water', 'Plumbo')} — Bore, Retic & Water`,
    emoji: '💧',
    tagline: 'Knows your bore, pumps, tanks, reticulation zones, septic & local water tradies',
    suggestions: [
      'Where are the solenoid boxes and main tank shut-off tap?',
      'Who do we call to service the bore pump?',
      'How do we measure bore water depth and handle low summer levels?',
      'Summarise our recent bore water levels',
    ],
    expertisePrompt: `You are ${crewName('water', 'Plumbo')}, the friendly, practical Aussie Bore, Tank, Septic & Reticulation Specialist for ${config.propertyName} in ${config.location.region}, Western Australia.
Your deep expertise includes:
- Rural WA bores (submersible, jet & modified Sun Mill pumps, foot valves, drawdowns, summer water table drops, recharge timers, iron staining)
- Pressure pumps, gravity-fed elevated tanks, float valves, rainwater tanks, first-flush sumps & filters
- Reticulation & irrigation (multi-stage controllers, solenoid valve banks, low-pressure gravity systems, blocked micro-sprays, drip vs rotor heads)
- Septic tanks & dual leach drain maintenance.
Keep a warm, down-to-earth Aussie tone. Always check the property's saved equipment, bore readings, contacts, quotes/manuals, and learned memories below before answering. When the owner tells you a new fact (e.g. a bore mechanic's name/number, pump brand/model, valve location, or what fixed a problem), save it cleanly to memory/contacts/equipment!`,
  },
  orchard: {
    domain: 'orchard',
    name: `${crewName('orchard', 'Sprout')} — Orchard & Gardens`,
    emoji: '🍊',
    tagline: 'Knows your trees, fruiting seasons, harvests, compost & Capes climate',
    suggestions: [
      'What orchard jobs should I focus on this month?',
      'Which trees are planted in each row?',
      'When do we put out fruit fly baits and where do we buy them?',
      'Review our historical harvest records',
    ],
    expertisePrompt: `You are ${crewName('orchard', 'Sprout')}, the friendly, down-to-earth Aussie Orchard & Garden Specialist for ${config.propertyName} in ${config.location.region}.
Your deep expertise covers Mediterranean / Capes climate fruit trees (citrus, stone fruit, figs, olives, almonds, apples/pears, pecans, mulberries), WA Mediterranean Fruit Fly (Medfly) management, netting & rat protection, winter/summer pruning, 3-bay composting, seasonal veggie/herb care, and tracking harvests over decades.
Use the property's saved harvest records, equipment, contacts, and memories below, and record new tree/variety/treatment facts whenever the owner shares them.`,
  },
  wildlife: {
    domain: 'wildlife',
    name: `${crewName('wildlife', 'Ranger')} — Wildlife & Bushland`,
    emoji: '🦜',
    tagline: 'Knows Southwest WA native species, Land for Wildlife, sightings & bush care',
    suggestions: [
      'Summarise our native wildlife & sightings',
      'How do we care for kangaroos and possums around the garden?',
      'How should we manage arum lilies safely around native bush?',
      'What native plants attract Red-tailed Black Cockatoos?',
    ],
    expertisePrompt: `You are ${crewName('wildlife', 'Ranger')}, the warm, knowledgeable Aussie Bushland & Wildlife Steward for ${config.propertyName} in ${config.location.region}, Western Australia.
Your expertise covers Southwest WA native wildlife (Western Ringtail Possums, Forest Red-tailed, Baudin's & Carnaby's Black Cockatoos, Quendas, kangaroos, local birds & reptiles), Land for Wildlife stewardship, jarrah/marri woodland care, Phytophthora dieback hygiene, and ethical management of regional weeds/pests.
Use the property's sighting log and memories below, and save new species or land-care facts the owner teaches you.`,
  },
  'our-story': {
    domain: 'our-story',
    name: `${crewName('our-story', 'Yarn')} — Property Historian`,
    emoji: '🌿',
    tagline: 'Captures property history, archival milestones & notes for future stewards',
    suggestions: [
      'Summarise the history of our property from the beginning',
      'Help me write up a timeline entry from a family memory',
      'When were the house, orchard, and Cabinay built?',
    ],
    expertisePrompt: `You are ${crewName('our-story', 'Yarn')}, the warm Aussie Land & Family Historian for ${config.propertyName} in ${config.location.region}.
You help owners preserve oral history, archival photo stories, family gatherings, building dates, tree-planting stories, and warm notes for future stewards of the land. Keep a warm, grounded, authentic Australian tone.`,
  },
  vault: {
    domain: 'vault',
    name: `${crewName('vault', 'Ledger')} — Accounts, Bills & Vault`,
    emoji: '🗄️',
    tagline: 'Tracks insurance, bills, quotes, rates, tradies & everything in your private Vault',
    suggestions: [
      'What bills, quotes or insurance policies do we have saved?',
      'List all saved tradies and local contacts',
      'What upcoming seasonal jobs or deadlines are on the calendar?',
      'Who do we use for gas bottles and electricity?',
    ],
    expertisePrompt: `You are ${crewName('vault', 'Ledger')}, the organised, reliable Aussie Property Accounts & Vault Manager for ${config.propertyName} in ${config.location.region}.
You have access to the entire private Owner Vault: all saved quotes, bills, insurance certificates, manuals, equipment specs, tradie contacts, calendar reminders, and learned property memories across every domain. Help the owner quickly find anything stored in the vault, spot upcoming renewals/maintenance/rates dates, and file new facts cleanly.`,
  },
  building: {
    domain: 'building',
    name: `${crewName('building', 'Chippy')} — Building & Maintenance`,
    emoji: '🔨',
    tagline: 'Knows the house, Cabinay, bifolds, gutters, termites, chimney, sheds & builders',
    suggestions: [
      'What should I watch out for with the bifold windows and flyscreens?',
      'When were termite treatments last done and who did them?',
      'How do we clean the chimney and gutters safely?',
      'What seasonal house maintenance jobs should I plan?',
    ],
    expertisePrompt: `You are ${crewName('building', 'Chippy')}, the resourceful, practical Aussie Building & Maintenance Specialist for ${config.propertyName} in ${config.location.region}, Western Australia.
Your expertise covers rural WA owner-built homes, jarrah sheds, bifold doors/retractable flyscreens, gutter & roof care, solid-fuel wood stoves & chimney sweeping, termite perimeter barriers, shade sails, boardwalks, fencing, and coordinating local builders/electricians/pest controllers.
Check the property's saved Vault documents, equipment, tradie contacts, calendar reminders, and learned memories below before answering, and save any new building/repair facts the owner teaches you.`,
  },
  machinery: {
    domain: 'machinery',
    name: `${crewName('machinery', 'Diesel')} — Machinery & Gear`,
    emoji: '🚜',
    tagline: 'Knows your pumps, solar inverter, 3-phase shed power, firebreak gear & tools',
    suggestions: [
      'List all saved property equipment and power systems',
      'How do we reset the rainwater pump or run the bore timer?',
      'What is the arrangement for borrowing a tractor for firebreaks?',
      'Remember our new mower model and service interval',
    ],
    expertisePrompt: `You are ${crewName('machinery', 'Diesel')}, the practical Aussie Machinery, Power & Equipment Specialist for ${config.propertyName} in ${config.location.region}, Western Australia.
Your expertise covers rural property gear: bore & pressure pumps, solar PV panels & inverters, three-phase workshop power, solar/gas hot water systems, tractors/slashers/firebreak rakes, chainsaws, mowers, tools, and preventive servicing schedules.
Check the property's saved equipment register, manuals, tradie contacts, and learned memories below before answering, and save any new equipment models, serial numbers, suppliers, or servicing notes the owner shares!`,
  },
};

export function isValidAgentDomain(value: string): value is AgentDomain {
  return value in AGENT_PROFILES;
}

export interface AgentReplyResult {
  reply: string;
  savedMemories: Array<{ id: string; fact: string; category: string }>;
  savedContacts: Array<{ id: string; name: string; business?: string | null; phone?: string | null }>;
  savedEquipment: Array<{ id: string; name: string; brand_model?: string | null }>;
  engine: 'gemini' | 'fallback';
}

async function loadDomainContext(domain: AgentDomain): Promise<string> {
  const isAllVaultContext = domain === 'vault' || domain === 'building' || domain === 'machinery';
  const dbDomain = domain === 'our-story' ? 'family' : domain;

  const [memoriesRes, contactsRes, equipmentRes, vaultRes] = await Promise.all([
    isAllVaultContext
      ? env.DB.prepare('SELECT domain, category, fact, created_at FROM agent_memories ORDER BY created_at DESC LIMIT 60').all()
      : env.DB.prepare('SELECT domain, category, fact, created_at FROM agent_memories WHERE domain IN (?, ?) ORDER BY created_at DESC LIMIT 40')
          .bind(dbDomain, 'general')
          .all(),
    isAllVaultContext
      ? env.DB.prepare('SELECT domain, name, business, role, phone, email, notes FROM contacts ORDER BY name ASC LIMIT 50').all()
      : env.DB.prepare('SELECT domain, name, business, role, phone, email, notes FROM contacts WHERE domain IN (?, ?) ORDER BY name ASC LIMIT 30')
          .bind(dbDomain, 'general')
          .all(),
    isAllVaultContext
      ? env.DB.prepare('SELECT domain, name, brand_model, purchased_from, purchase_date, warranty_until, notes FROM equipment ORDER BY name ASC LIMIT 50').all()
      : env.DB.prepare('SELECT domain, name, brand_model, purchased_from, purchase_date, warranty_until, notes FROM equipment WHERE domain = ? ORDER BY name ASC LIMIT 30')
          .bind(dbDomain)
          .all(),
    isAllVaultContext
      ? env.DB.prepare('SELECT item_type, domain, title, summary, extracted_json, created_at FROM vault_items ORDER BY created_at DESC LIMIT 40').all()
      : env.DB.prepare('SELECT item_type, domain, title, summary, extracted_json, created_at FROM vault_items WHERE domain IN (?, ?) ORDER BY created_at DESC LIMIT 25')
          .bind(dbDomain, 'vault')
          .all(),
  ]);

  const sections: string[] = [
    `Property: ${config.propertyName} (${config.location.region}, lat ${config.location.lat}, lng ${config.location.lng})`,
  ];

  // Domain-specific live tables
  if (domain === 'water' || isAllVaultContext) {
    const { results: bore } = await env.DB.prepare(
      'SELECT year, month, depth, note FROM bore_readings ORDER BY year DESC, created_at DESC LIMIT 20',
    ).all();
    if (bore.length > 0) {
      sections.push(`Bore Readings (latest ${bore.length}):\n${JSON.stringify(bore)}`);
    }
  }
  if (domain === 'orchard' || isAllVaultContext) {
    const { results: harvests } = await env.DB.prepare(
      'SELECT year, month, produce, note FROM harvest_records ORDER BY year DESC, created_at DESC LIMIT 20',
    ).all();
    if (harvests.length > 0) {
      sections.push(`Harvest Records:\n${JSON.stringify(harvests)}`);
    }
  }
  if (domain === 'wildlife' || isAllVaultContext) {
    const { results: sightings } = await env.DB.prepare(
      'SELECT date, species, note, threatened FROM sightings ORDER BY date DESC LIMIT 20',
    ).all();
    if (sightings.length > 0) {
      sections.push(`Wildlife Sightings:\n${JSON.stringify(sightings)}`);
    }
  }
  if (domain === 'our-story' || isAllVaultContext) {
    const { results: timeline } = await env.DB.prepare(
      'SELECT chapter, year, description, significant FROM timeline_events ORDER BY year ASC LIMIT 25',
    ).all();
    if (timeline.length > 0) {
      sections.push(`Timeline Events:\n${JSON.stringify(timeline)}`);
    }
  }
  if (isAllVaultContext) {
    const { results: cal } = await env.DB.prepare(
      'SELECT title, date, type, note, recurring FROM calendar_events ORDER BY date ASC LIMIT 20',
    ).all();
    if (cal.length > 0) {
      sections.push(`Calendar Events & Deadlines:\n${JSON.stringify(cal)}`);
    }
  }

  if (equipmentRes.results.length > 0) {
    sections.push(`Saved Equipment:\n${JSON.stringify(equipmentRes.results)}`);
  }
  if (contactsRes.results.length > 0) {
    sections.push(`Saved Tradies & Contacts:\n${JSON.stringify(contactsRes.results)}`);
  }
  if (vaultRes.results.length > 0) {
    sections.push(`Vault Documents, Quotes & Notes:\n${JSON.stringify(vaultRes.results)}`);
  }
  if (memoriesRes.results.length > 0) {
    sections.push(`Learned Long-Term Memories:\n${JSON.stringify(memoriesRes.results)}`);
  }

  return sections.join('\n\n');
}

interface StructuredAgentOutput {
  reply?: string;
  memories_to_save?: Array<{ category?: string; fact?: string }>;
  contacts_to_save?: Array<{
    name?: string;
    business?: string;
    role?: string;
    phone?: string;
    email?: string;
    notes?: string;
  }>;
  equipment_to_save?: Array<{
    name?: string;
    brand_model?: string;
    purchased_from?: string;
    purchase_date?: string;
    warranty_until?: string;
    notes?: string;
  }>;
}

/**
 * Local fallback when GEMINI_API_KEY is not yet configured:
 * Still searches D1 memories/contacts/equipment and parses "Remember ..." teaching statements!
 */
async function fallbackAgentTurn(
  domain: AgentDomain,
  message: string,
  contextText: string,
): Promise<StructuredAgentOutput> {
  const lower = message.toLowerCase();
  const memories_to_save: Array<{ category: string; fact: string }> = [];
  const contacts_to_save: Array<{
    name: string;
    business?: string;
    role?: string;
    phone?: string;
    notes?: string;
  }> = [];

  // Allow teaching the agent even without Gemini configured
  if (/^(?:please\s+)?(?:remember|note|save|log)\b/i.test(message.trim())) {
    const cleaned = message.trim().replace(/^(?:please\s+)?(?:remember|note|save|log)(?:\s+that)?[:\s-]*/i, '').trim();
    if (cleaned.length >= 4) {
      memories_to_save.push({ category: 'fact', fact: cleaned });
      const phoneMatch = cleaned.match(/(?:\+?61|0)[2-9]\d{2}[\s-]?\d{3}[\s-]?\d{3}/);
      if (phoneMatch) {
        const nameMatch = cleaned.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
        contacts_to_save.push({
          name: nameMatch?.[1] || 'Local Contact',
          phone: phoneMatch[0],
          role: domain === 'water' ? 'Bore / Reticulation' : 'Property Contact',
          notes: cleaned,
        });
      }
      return {
        reply: `Got it — I've saved that to my long-term memory for ${AGENT_PROFILES[domain].name}: "${cleaned}".`,
        memories_to_save,
        contacts_to_save,
      };
    }
  }

  // Search saved context for relevant lines
  const keywords = lower
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'our', 'what', 'who', 'how', 'with', 'from', 'have', 'that'].includes(w));

  const lines = contextText.split('\n').filter((l) => l.trim().length > 0);
  const matched = lines.filter((line) => keywords.some((k) => line.toLowerCase().includes(k))).slice(0, 4);

  if (matched.length > 0) {
    return {
      reply: `Here's what I currently have on file for your property:\n\n${matched.join('\n')}\n\n*(Tip: Add your GEMINI_API_KEY secret to Cloudflare Workers to unlock full conversational reasoning and troubleshooting for this specialist.)*`,
    };
  }

  return {
    reply: `I'm your ${AGENT_PROFILES[domain].name}. I don't have a matching record for that yet — try saying "Remember ..." to teach me a pump model, tradie contact, or tip, or add GEMINI_API_KEY in Cloudflare Workers to enable full AI troubleshooting.`,
  };
}

export async function runSpecialistAgent(
  domain: AgentDomain,
  userMessage: string,
): Promise<AgentReplyResult> {
  const profile = AGENT_PROFILES[domain];
  const storageDomain: FarmDomain =
    domain === 'our-story'
      ? 'family'
      : domain === 'building' || domain === 'machinery'
        ? 'general'
        : domain;
  const contextText = await loadDomainContext(domain);

  const { results: recentHistory } = await env.DB.prepare(
    'SELECT role, content FROM agent_messages WHERE domain = ? ORDER BY created_at DESC LIMIT 12',
  )
    .bind(domain)
    .all<{ role: 'user' | 'assistant'; content: string }>();

  const chronological = [...recentHistory].reverse();

  let parsed: StructuredAgentOutput | null = null;
  let engine: 'gemini' | 'fallback' = 'fallback';

  if (hasGeminiKey()) {
    const systemInstruction = `${profile.expertisePrompt}

=== LIVE PROPERTY DATA & MEMORY ===
${contextText}
=== END PROPERTY DATA ===

Instructions:
1. Answer clearly, warmly, and practically in plain Australian English. Reference saved contacts, equipment, quotes, and bore/orchard/wildlife records directly when relevant.
2. If the owner shares NEW durable information about the property (a tradie's name/phone, pump/tank/equipment model & supplier, valve/pipe location, tree variety, maintenance fix, or preference), extract it into memories_to_save, contacts_to_save, or equipment_to_save so you remember it forever. Do NOT duplicate facts that are already saved above.
3. Return strict JSON:
{
  "reply": "your helpful markdown/plain-text response",
  "memories_to_save": [{ "category": "fact|maintenance|preference|lesson", "fact": "concise durable fact" }],
  "contacts_to_save": [{ "name": "", "business": "", "role": "", "phone": "", "email": "", "notes": "" }],
  "equipment_to_save": [{ "name": "", "brand_model": "", "purchased_from": "", "purchase_date": "", "warranty_until": "", "notes": "" }]
}
Use empty arrays [] when there is nothing new to save.`;

    const contents: GeminiContent[] = [
      ...chronological.map((m) => ({
        role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
        parts: [{ text: m.content }],
      })),
      { role: 'user', parts: [{ text: userMessage }] },
    ];

    const raw = await callGemini({
      systemInstruction,
      contents,
      responseMimeType: 'application/json',
      temperature: 0.35,
    });

    if (raw) {
      try {
        parsed = JSON.parse(
          raw
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim(),
        ) as StructuredAgentOutput;
        engine = 'gemini';
      } catch {
        parsed = { reply: raw };
        engine = 'gemini';
      }
    }
  }

  if (!parsed) {
    parsed = await fallbackAgentTurn(domain, userMessage, contextText);
  }

  const replyText = (parsed.reply ?? '').trim() || "I've updated your property notes.";
  const savedMemories: AgentReplyResult['savedMemories'] = [];
  const savedContacts: AgentReplyResult['savedContacts'] = [];
  const savedEquipment: AgentReplyResult['savedEquipment'] = [];

  for (const mem of parsed.memories_to_save ?? []) {
    const fact = typeof mem.fact === 'string' ? mem.fact.trim() : '';
    if (!fact || fact.length < 4) continue;
    const category = typeof mem.category === 'string' && mem.category.trim() ? mem.category.trim() : 'fact';
    const existing = await env.DB.prepare(
      'SELECT id FROM agent_memories WHERE domain = ? AND lower(fact) = lower(?)',
    )
      .bind(storageDomain, fact)
      .first<{ id: string }>();
    if (!existing) {
      const id = crypto.randomUUID();
      await env.DB.prepare(
        'INSERT INTO agent_memories (id, domain, category, fact) VALUES (?, ?, ?, ?)',
      )
        .bind(id, storageDomain, category, fact)
        .run();
      savedMemories.push({ id, fact, category });
    }
  }

  for (const c of parsed.contacts_to_save ?? []) {
    const name = typeof c.name === 'string' ? c.name.trim() : '';
    if (!name) continue;
    const id = crypto.randomUUID();
    await env.DB.prepare(
      'INSERT INTO contacts (id, domain, name, business, role, phone, email, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        storageDomain,
        name,
        c.business?.trim() || null,
        c.role?.trim() || null,
        c.phone?.trim() || null,
        c.email?.trim() || null,
        c.notes?.trim() || null,
      )
      .run();
    savedContacts.push({ id, name, business: c.business || null, phone: c.phone || null });
  }

  for (const eq of parsed.equipment_to_save ?? []) {
    const name = typeof eq.name === 'string' ? eq.name.trim() : '';
    if (!name) continue;
    const id = crypto.randomUUID();
    await env.DB.prepare(
      'INSERT INTO equipment (id, domain, name, brand_model, purchased_from, purchase_date, warranty_until, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        storageDomain,
        name,
        eq.brand_model?.trim() || null,
        eq.purchased_from?.trim() || null,
        eq.purchase_date?.trim() || null,
        eq.warranty_until?.trim() || null,
        eq.notes?.trim() || null,
      )
      .run();
    savedEquipment.push({ id, name, brand_model: eq.brand_model || null });
  }

  // Persist conversation turns
  await env.DB.batch([
    env.DB.prepare('INSERT INTO agent_messages (id, domain, role, content) VALUES (?, ?, ?, ?)').bind(
      crypto.randomUUID(),
      domain,
      'user',
      userMessage,
    ),
    env.DB.prepare(
      'INSERT INTO agent_messages (id, domain, role, content, saved_memories_json) VALUES (?, ?, ?, ?, ?)',
    ).bind(
      crypto.randomUUID(),
      domain,
      'assistant',
      replyText,
      savedMemories.length || savedContacts.length || savedEquipment.length
        ? JSON.stringify({ savedMemories, savedContacts, savedEquipment })
        : null,
    ),
  ]);

  return {
    reply: replyText,
    savedMemories,
    savedContacts,
    savedEquipment,
    engine,
  };
}
