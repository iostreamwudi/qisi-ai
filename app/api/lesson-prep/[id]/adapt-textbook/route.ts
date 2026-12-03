import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { withRequestOwner } from '@/lib/server/identity/with-owner';
import { createLessonPlan, getLessonPlanById } from '@/lib/qisi/lesson-prep-db';
import { adaptLessonPlanTextbookWithArk } from '@/lib/qisi/ark-lesson-generator';
import { checkRateLimit } from '@/lib/qisi/rate-limit';
import { recordTelemetryEvent } from '@/lib/qisi/telemetry';
import { normalizeTextbookVersion } from '@/lib/qisi/textbook-catalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const { id } = await context.params;
      const sourcePlan = await getLessonPlanById(id, ownerId);
      if (!sourcePlan) {
        return NextResponse.json(
          { error: '未找到原教案，或当前账号无权访问。' },
          { status: 404, headers: responseHeaders },
        );
      }

      const body = (await req.json()) as Record<string, unknown>;
      const textbookVersion = normalizeTextbookVersion(String(body.textbookVersion ?? ''));
      const textbookVolume = String(body.textbookVolume ?? '').trim();
      const textbookChapter = String(body.textbookChapter ?? '').trim();
      const notes = String(body.notes ?? '').trim();

      const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
      const rl = checkRateLimit(`lesson-gen:${ownerId}:${ip}`, 20, 60 * 60 * 1000);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: `请求过于频繁，请 ${Math.ceil(rl.retryAfterSeconds / 60)} 分钟后再试。` },
          { status: 429, headers: responseHeaders },
        );
      }

      const adaptedDraft = await adaptLessonPlanTextbookWithArk(sourcePlan, {
        textbookVersion,
        textbookVolume,
        textbookChapter,
        notes,
      });
      const saved = await createLessonPlan(adaptedDraft, ownerId);

      void recordTelemetryEvent(ownerId, 'lesson_adapted_textbook', {
        sourcePlanId: sourcePlan.id,
        newPlanId: saved.id,
        fromVersion: sourcePlan.textbookVersion ?? '',
        toVersion: textbookVersion,
      });

      return NextResponse.json({ plan: saved }, { status: 201, headers: responseHeaders });
    } catch (error) {
      console.error('[lesson-prep adapt-textbook POST]', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : '换版本重构教案失败，请稍后重试。' },
        { status: 500, headers: responseHeaders },
      );
    }
  });
}
