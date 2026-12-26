import { env } from 'cloudflare:workers';
import { requireOwner } from '@/lib/server/auth';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireOwner(request);
  if (auth.response) return auth.response;

  const { id } = await context.params;
  await env.DB.prepare('DELETE FROM agent_memories WHERE id = ?').bind(id).run();
  return Response.json({ ok: true });
}
