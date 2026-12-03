import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { withRequestOwner } from '@/lib/server/identity/with-owner';
import {
  deleteLessonPlan,
  getLessonPlanById,
  updateLessonPlan,
} from '@/lib/qisi/lesson-prep-db';
import type { LessonPlanDraft } from '@/lib/qisi/lesson-prep-types';
import { recordTelemetryEvent } from '@/lib/qisi/telemetry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(req: NextRequest, context: RouteContext) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const { id } = await context.params;
      const plan = await getLessonPlanById(id, ownerId);
      if (!plan) {
        return NextResponse.json({ error: '未找到该教案或无权查看' }, { status: 404, headers: responseHeaders });
      }
      return NextResponse.json({ plan }, { headers: responseHeaders });
    } catch (error) {
      console.error('[lesson-prep/:id GET]', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : '读取教案失败' },
        { status: 500, headers: responseHeaders },
      );
    }
  });
}

export async function PUT(req: NextRequest, context: RouteContext) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const { id } = await context.params;
      const body = (await req.json()) as Partial<LessonPlanDraft>;
      const outcome = await updateLessonPlan(id, body, ownerId);
      if (outcome === 'not_found') {
        return NextResponse.json({ error: '未找到该教案' }, { status: 404, headers: responseHeaders });
      }
      if (outcome === 'forbidden') {
        return NextResponse.json({ error: '无权修改其他教师的教案' }, { status: 403, headers: responseHeaders });
      }
      void recordTelemetryEvent(ownerId, 'lesson_saved', {
        forked: outcome.forked,
        customBlocksCount: outcome.plan.customBlocks.length,
      });
      return NextResponse.json(
        { plan: outcome.plan, forked: outcome.forked },
        { headers: responseHeaders },
      );
    } catch (error) {
      console.error('[lesson-prep/:id PUT]', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : '保存教案失败' },
        { status: 500, headers: responseHeaders },
      );
    }
  });
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const { id } = await context.params;
      const outcome = await deleteLessonPlan(id, ownerId);
      if (outcome === 'not_found') {
        return NextResponse.json({ error: '未找到该教案' }, { status: 404, headers: responseHeaders });
      }
      if (outcome === 'forbidden_template') {
        return NextResponse.json(
          { error: '系统内置示例模板不可删除，您可直接编辑它会为您自动生成个人副本。' },
          { status: 403, headers: responseHeaders },
        );
      }
      if (outcome === 'forbidden') {
        return NextResponse.json({ error: '无权删除其他教师的教案' }, { status: 403, headers: responseHeaders });
      }
      return NextResponse.json({ ok: true }, { headers: responseHeaders });
    } catch (error) {
      console.error('[lesson-prep/:id DELETE]', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : '删除教案失败' },
        { status: 500, headers: responseHeaders },
      );
    }
  });
}
