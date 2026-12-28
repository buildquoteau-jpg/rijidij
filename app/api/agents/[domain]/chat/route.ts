import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';
import {
  AGENT_PROFILES,
  isValidAgentDomain,
  runSpecialistAgent,
} from '@/lib/server/agents';

export async function GET(
  request: Request,
  context: { params: Promise<{ domain: string }> },
): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { domain } = await context.params;
  if (!isValidAgentDomain(domain)) {
    return Response.json({ error: 'Unknown specialist agent' }, { status: 404 });
  }

  const storageDomain = domain === 'our-story' ? 'family' : domain;
  const isVault = domain === 'vault' || domain === 'building' || domain === 'machinery';

  const [messagesRes, memoriesRes, contactsRes, equipmentRes] = await Promise.all([
    env.DB.prepare(
      'SELECT id, role, content, saved_memories_json, created_at FROM agent_messages WHERE domain = ? ORDER BY created_at ASC LIMIT 60',
    )
      .bind(domain)
      .all<{
        id: string;
        role: 'user' | 'assistant';
        content: string;
        saved_memories_json: string | null;
        created_at: string;
      }>(),
    isVault
      ? env.DB.prepare('SELECT id, domain, category, fact, created_at FROM agent_memories ORDER BY created_at DESC LIMIT 60').all()
      : env.DB.prepare(
          'SELECT id, domain, category, fact, created_at FROM agent_memories WHERE domain IN (?, ?) ORDER BY created_at DESC LIMIT 40',
        )
          .bind(storageDomain, 'general')
          .all(),
    isVault
      ? env.DB.prepare('SELECT * FROM contacts ORDER BY name ASC LIMIT 50').all()
      : env.DB.prepare('SELECT * FROM contacts WHERE domain IN (?, ?) ORDER BY name ASC LIMIT 30')
          .bind(storageDomain, 'general')
          .all(),
    isVault
      ? env.DB.prepare('SELECT * FROM equipment ORDER BY name ASC LIMIT 50').all()
      : env.DB.prepare('SELECT * FROM equipment WHERE domain = ? ORDER BY name ASC LIMIT 30')
          .bind(storageDomain)
          .all(),
  ]);

  const profile = AGENT_PROFILES[domain];

  return Response.json(
    {
      profile: {
        domain: profile.domain,
        name: profile.name,
        emoji: profile.emoji,
        tagline: profile.tagline,
        suggestions: profile.suggestions,
      },
      messages: messagesRes.results.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        saved: m.saved_memories_json ? JSON.parse(m.saved_memories_json) : null,
        created_at: m.created_at,
      })),
      memories: memoriesRes.results,
      contacts: contactsRes.results,
      equipment: equipmentRes.results,
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ domain: string }> },
): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { domain } = await context.params;
  if (!isValidAgentDomain(domain)) {
    return Response.json({ error: 'Unknown specialist agent' }, { status: 404 });
  }

  let body: { message?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return Response.json({ error: 'Message is required' }, { status: 400 });
  }

  const result = await runSpecialistAgent(domain, message);
  return Response.json({ data: result });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ domain: string }> },
): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { domain } = await context.params;
  if (!isValidAgentDomain(domain)) {
    return Response.json({ error: 'Unknown specialist agent' }, { status: 404 });
  }

  await env.DB.prepare('DELETE FROM agent_messages WHERE domain = ?').bind(domain).run();
  return Response.json({ ok: true });
}
