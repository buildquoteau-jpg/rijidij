import { getOwnerFromRequest } from '@/lib/server/auth';

export async function GET(request: Request): Promise<Response> {
  const owner = await getOwnerFromRequest(request);
  return Response.json(
    { user: owner, isOwner: Boolean(owner) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
