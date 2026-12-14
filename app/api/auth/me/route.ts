import { cookies } from 'next/headers';
import { QISI_SESSION_COOKIE, resolveQisiSessionAccount } from '@/lib/qisi/auth-db';

export const runtime = 'nodejs';

export async function GET(): Promise<Response> {
  const jar = await cookies();
  const rawToken = jar.get(QISI_SESSION_COOKIE)?.value;
  const account = await resolveQisiSessionAccount(rawToken);
  return Response.json(
    { account },
    {
      status: 200,
      headers: { 'cache-control': 'no-store' },
    },
  );
}
