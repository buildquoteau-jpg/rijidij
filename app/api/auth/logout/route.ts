import { clearSessionCookie } from '@/lib/server/auth';

export async function POST(request: Request): Promise<Response> {
  return Response.json(
    { ok: true },
    {
      headers: {
        'Set-Cookie': clearSessionCookie(request),
        'Cache-Control': 'no-store',
      },
    },
  );
}
