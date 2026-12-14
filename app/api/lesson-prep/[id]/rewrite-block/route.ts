import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { withRequestOwner } from '@/lib/server/identity/with-owner';
import { getLessonPlanById } from '@/lib/qisi/lesson-prep-db';
import {
  rewriteLessonBlockWithArk,
  type RewriteBlockSection,
} from '@/lib/qisi/ark-lesson-generator';
import { checkRateLimit } from '@/lib/qisi/rate-limit';
import { recordTelemetryEvent } from '@/lib/qisi/telemetry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_SECTIONS = new Set<RewriteBlockSection>([
  'learningObjectives',
  'subskills',
  'lessonStages',
  'differentiation',
  'socraticGuidelines',
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const { id } = await context.params;
      const plan = await getLessonPlanById(id, ownerId);
      if (!plan) {
        return NextResponse.json(
          { error: '未找到该教案或无权访问。' },
          { status: 404, headers: responseHeaders },
        );
      }

      const body = (await req.json()) as { section?: string; instruction?: string };
      const section = body.section as RewriteBlockSection;
      const instruction = String(body.instruction ?? '').trim();
      if (!VALID_SECTIONS.has(section)) {
        return NextResponse.json(
          { error: '不支持的教案改写模块。' },
          { status: 400, headers: responseHeaders },
        );
      }
      if (!instruction || instruction.length > 500) {
        return NextResponse.json(
          { error: '请输入具体的改写方向（500 字以内）。' },
          { status: 400, headers: responseHeaders },
        );
      }

      const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
      const rl = checkRateLimit(`lesson-rewrite:${ownerId}:${ip}`, 40, 60 * 60 * 1000);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: `局部改写过于频繁，请 ${rl.retryAfterSeconds} 秒后再试。` },
          { status: 429, headers: responseHeaders },
        );
      }

      const result = await rewriteLessonBlockWithArk({ plan, section, instruction });
      void recordTelemetryEvent(ownerId, 'lesson_block_rewritten', {
        planId: id,
        section,
      });
      return NextResponse.json(result, { status: 200, headers: responseHeaders });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'AI 局部改写失败，请重试。' },
        { status: 500, headers: responseHeaders },
      );
    }
  });
}
