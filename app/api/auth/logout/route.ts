import { cookies } from 'next/headers';
import {
  buildClearQisiSessionCookie,
  deleteQisiAuthSession,
  QISI_SESSION_COOKIE,
} from '@/lib/qisi/auth-db';

export const runtime = 'nodejs';

export async function POST(): Promise<Response> {
  const jar = await cookies();
  const rawToken = jar.get(QISI_SESSION_COOKIE)?.value;
  await deleteQisiAuthSession(rawToken);
  const headers = new Headers({ 'cache-control': 'no-store' });
  headers.append('Set-Cookie', buildClearQisiSessionCookie());
  return Response.json({ ok: true }, { status: 200, headers });
}
