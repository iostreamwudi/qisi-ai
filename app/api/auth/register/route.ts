import { readAnonymousOwnerId } from '@/lib/server/identity/anonymous-cookie';
import { runPendingClaim } from '@/lib/persistence/owner-claim-http';
import { OWNER_ROLES, type OwnerPrincipal } from '@/lib/server/identity/types';
import {
  buildQisiSessionCookie,
  createQisiAuthSession,
  mergeQisiAnonymousOwnerData,
  registerQisiAccount,
} from '@/lib/qisi/auth-db';
import { checkRateLimit } from '@/lib/qisi/rate-limit';
import { recordTelemetryEvent } from '@/lib/qisi/telemetry';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const rl = checkRateLimit(`auth-register:${ip}`, 10, 60 * 60 * 1000);
  if (!rl.allowed) {
    return Response.json(
      { error: `注册请求过于频繁，请 ${rl.retryAfterSeconds} 秒后再试` },
      { status: 429 },
    );
  }

  let body: { identifier?: string; password?: string; displayName?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '请求格式错误' }, { status: 400 });
  }

  try {
    const account = await registerQisiAccount({
      identifier: body.identifier || '',
      password: body.password || '',
      displayName: body.displayName,
    });
    const rawToken = await createQisiAuthSession(account.id);
    const headers = new Headers({ 'cache-control': 'no-store' });
    headers.append('Set-Cookie', buildQisiSessionCookie(rawToken));

    // Seamlessly merge any existing anonymous lessons/courses/profile from this browser
    let movedLessons = 0;
    const anonOwnerId = readAnonymousOwnerId(request.headers);
    if (anonOwnerId && anonOwnerId !== account.ownerId) {
      const merged = await mergeQisiAnonymousOwnerData(anonOwnerId, account.ownerId);
      movedLessons = merged.movedLessons;
      try {
        const principal: OwnerPrincipal = {
          ownerId: account.ownerId,
          kind: 'user',
          roles: new Set<string>([OWNER_ROLES.coursePublish]),
          assurance: 'verified',
          pendingClaim: { fromOwnerId: anonOwnerId, assurance: 'unverified-legacy' },
        };
        const claimOutcome = await runPendingClaim(principal);
        for (const cookie of claimOutcome.setCookies) headers.append('Set-Cookie', cookie);
      } catch {
        // Non-fatal: Qisi tables already merged cleanly
      }
    }

    void recordTelemetryEvent(account.ownerId, 'account_registered', { movedLessons });
    return Response.json({ account, movedLessons }, { status: 201, headers });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : '注册失败，请稍后重试' },
      { status: 400 },
    );
  }
}
