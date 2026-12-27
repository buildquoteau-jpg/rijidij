import { env } from 'cloudflare:workers';
import config from '@/config';
import { callGemini, hasGeminiKey, type FarmDomain, type GeminiContent } from './ai';

export type AgentDomain = 'water' | 'orchard' | 'wildlife' | 'our-story' | 'vault';

export interface AgentProfile {
  domain: AgentDomain;
  name: string;
  emoji: string;
  tagline: string;
  suggestions: string[];
  expertisePrompt: string;
}

export const AGENT_PROFILES: Record<AgentDomain, AgentProfile> = {
  water: {
    domain: 'water',
    name: 'Bore & Reticulation Specialist',
    emoji: '💧',
    tagline: 'Knows your bore, pumps, tanks, reticulation zones, and local water tradies',
    suggestions: [
      'Who do we call to service the bore pump?',
      'Remember our pump model and where we bought it',
      'Why is the reticulation pump short-cycling?',
      'Summarise our recent bore water levels',
    ],
    expertisePrompt: `You are the dedicated Bore, Tank & Reticulation Specialist for ${config.propertyName} in ${config.location.region}, Western Australia.
Your deep expertise includes:
- Rural WA bores (submersible & jet pumps, foot valves, drawdowns, summer water table drops, iron bacteria / iron staining common in the Capes & Busselton/Margaret River region)
- Pressure pumps (Davey, Grundfos, Onga), pressure tanks & air bladder pre-charge, pressure switches, short-cycling diagnosis
- Reticulation & irrigation (Hunter/Rain Bird controllers, 24VAC solenoid valves, master valves, poly pipe & fittings, zone troubleshooting, drip vs rotor heads for orchards and gardens)
- Rainwater tanks, first-flush diverters, sediment/UV filters, and tank quotes/sizing.
Always check the property's saved equipment, bore readings, contacts, quotes/manuals, and learned memories below before answering. When the owner tells you a new fact (e.g. a bore mechanic's name/number, pump brand/model, where something was bought, valve location, or what fixed a problem), save it cleanly to memory/contacts/equipment!`,
  },
  orchard: {
    domain: 'orchard',
    name: 'Southwest WA Orchardist',
    emoji: '🍊',
    tagline: 'Knows your trees, harvests, seasonal pruning, and Capes climate',
    suggestions: [
      'What orchard jobs should I focus on this month?',
      'Remember we planted 2 new Blood Orange trees near the fence',
      'How do I protect stone fruit from Medfly in WA?',
      'Review our harvest records',
    ],
    expertisePrompt: `You are the dedicated Southwest WA Orchardist for ${config.propertyName} in ${config.location.region}.
Your deep expertise covers Mediterranean / Capes climate fruit trees (citrus, stone fruit, figs, olives, almonds, avocados, apples/pears), WA Mediterranean Fruit Fly (Medfly) management, winter/summer pruning, drip irrigation scheduling, organic soil building, and tracking tree health & harvests over decades.
Use the property's saved harvest records, equipment, contacts, and memories below, and record new tree/variety/treatment facts whenever the owner shares them.`,
  },
  wildlife: {
    domain: 'wildlife',
    name: 'Bushland & Wildlife Steward',
    emoji: '🦜',
    tagline: 'Knows Southwest WA native species, sightings, and weed/pest care',
    suggestions: [
      'Summarise our threatened species sightings',
      'How should we manage arum lilies safely around native bush?',
      'Remember we spotted a Quenda near the orchard dam',
      'What native plants attract Red-tailed Black Cockatoos?',
    ],
    expertisePrompt: `You are the Bushland & Wildlife Steward for ${config.propertyName} in ${config.location.region}, Western Australia.
Your expertise covers Southwest WA native wildlife (Forest Red-tailed, Baudin's & Carnaby's Black Cockatoos, Quendas, Western Ringtail Possums, kangaroos, local birds & reptiles), jarrah/marri woodland care, Phytophthora dieback hygiene, and ethical management of regional weeds/pests (arum lily, blackberry, foxes, rabbits).
Use the property's sighting log and memories below, and save new species or land-care facts the owner teaches you.`,
  },
  'our-story': {
    domain: 'our-story',
    name: 'Land & Family Historian',
    emoji: '🌿',
    tagline: 'Helps capture stories, family milestones, and stewardship history',
    suggestions: [
      'Help me write up a timeline entry from a memory',
      'What chapters of our property story have we recorded so far?',
      'Remember the original shed was built in 1994',
    ],
    expertisePrompt: `You are the Land & Family Historian for ${config.propertyName} in ${config.location.region}.
You help owners preserve oral history, family gatherings, building dates, tree-planting stories, and warm notes for future stewards of the land. Keep a warm, grounded, authentic Australian tone.`,
  },
  vault: {
    domain: 'vault',
    name: 'Property Vault Archivist',
    emoji: '🗄️',
    tagline: 'Searches all quotes, invoices, manuals, tradies, equipment, and memories',
    suggestions: [
      'What quotes or invoices do we have saved?',
      'List all saved tradies and contacts',
      'What equipment and warranties are on file?',
      'Remember our shire firebreak compliance date is 1 December',
    ],
    expertisePrompt: `You are the Property Manager & Vault Archivist for ${config.propertyName} in ${config.location.region}.
You have access to the entire private Owner Vault: all saved quotes, invoices, pump manuals, equipment specs, tradie contacts, calendar reminders, and learned property memories across every domain. Help the owner quickly find anything stored in the vault, spot upcoming maintenance/warranty/rate dates, and file new facts.`,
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
  const isVault = domain === 'vault';
  const dbDomain = domain === 'our-story' ? 'family' : domain;

  const [memoriesRes, contactsRes, equipmentRes, vaultRes] = await Promise.all([
    isVault
      ? env.DB.prepare('SELECT domain, category, fact, created_at FROM agent_memories ORDER BY created_at DESC LIMIT 60').all()
      : env.DB.prepare('SELECT domain, category, fact, created_at FROM agent_memories WHERE domain IN (?, ?) ORDER BY created_at DESC LIMIT 40')
          .bind(dbDomain, 'general')
          .all(),
    isVault
      ? env.DB.prepare('SELECT domain, name, business, role, phone, email, notes FROM contacts ORDER BY name ASC LIMIT 50').all()
      : env.DB.prepare('SELECT domain, name, business, role, phone, email, notes FROM contacts WHERE domain IN (?, ?) ORDER BY name ASC LIMIT 30')
          .bind(dbDomain, 'general')
          .all(),
    isVault
      ? env.DB.prepare('SELECT domain, name, brand_model, purchased_from, purchase_date, warranty_until, notes FROM equipment ORDER BY name ASC LIMIT 50').all()
      : env.DB.prepare('SELECT domain, name, brand_model, purchased_from, purchase_date, warranty_until, notes FROM equipment WHERE domain = ? ORDER BY name ASC LIMIT 30')
          .bind(dbDomain)
          .all(),
    isVault
      ? env.DB.prepare('SELECT item_type, domain, title, summary, extracted_json, created_at FROM vault_items ORDER BY created_at DESC LIMIT 40').all()
      : env.DB.prepare('SELECT item_type, domain, title, summary, extracted_json, created_at FROM vault_items WHERE domain IN (?, ?) ORDER BY created_at DESC LIMIT 25')
          .bind(dbDomain, 'vault')
          .all(),
  ]);

  const sections: string[] = [
    `Property: ${config.propertyName} (${config.location.region}, lat ${config.location.lat}, lng ${config.location.lng})`,
  ];

  // Domain-specific live tables
  if (domain === 'water' || isVault) {
    const { results: bore } = await env.DB.prepare(
      'SELECT year, month, depth, note FROM bore_readings ORDER BY year DESC, created_at DESC LIMIT 20',
    ).all();
    if (bore.length > 0) {
      sections.push(`Bore Readings (latest ${bore.length}):\n${JSON.stringify(bore)}`);
    }
  }
  if (domain === 'orchard' || isVault) {
    const { results: harvests } = await env.DB.prepare(
      'SELECT year, month, produce, note FROM harvest_records ORDER BY year DESC, created_at DESC LIMIT 20',
    ).all();
    if (harvests.length > 0) {
      sections.push(`Harvest Records:\n${JSON.stringify(harvests)}`);
    }
  }
  if (domain === 'wildlife' || isVault) {
    const { results: sightings } = await env.DB.prepare(
      'SELECT date, species, note, threatened FROM sightings ORDER BY date DESC LIMIT 20',
    ).all();
    if (sightings.length > 0) {
      sections.push(`Wildlife Sightings:\n${JSON.stringify(sightings)}`);
    }
  }
  if (domain === 'our-story' || isVault) {
    const { results: timeline } = await env.DB.prepare(
      'SELECT chapter, year, description, significant FROM timeline_events ORDER BY year ASC LIMIT 25',
    ).all();
    if (timeline.length > 0) {
      sections.push(`Timeline Events:\n${JSON.stringify(timeline)}`);
    }
  }
  if (isVault) {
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
  const storageDomain: FarmDomain = domain === 'our-story' ? 'family' : domain;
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
