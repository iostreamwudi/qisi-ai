import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { extractText } from 'unpdf';
import { withRequestOwner } from '@/lib/server/identity/with-owner';
import { createLessonPlan, listLessonPlans } from '@/lib/qisi/lesson-prep-db';
import { generateLessonPlanWithArk } from '@/lib/qisi/ark-lesson-generator';
import type { LessonPlanDraft } from '@/lib/qisi/lesson-prep-types';
import { getTeacherProfile } from '@/lib/qisi/teacher-profile-db';
import { formatTeacherProfilePromptBlock } from '@/lib/qisi/teacher-profile-types';
import { checkRateLimit } from '@/lib/qisi/rate-limit';
import { recordTelemetryEvent } from '@/lib/qisi/telemetry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

async function extractUploadedFileText(file: File): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('参考文件大小不能超过 8MB。');
  }
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const arrayBuffer = await file.arrayBuffer();
    const result = await extractText(new Uint8Array(arrayBuffer), { mergePages: true });
    return (Array.isArray(result.text) ? result.text.join('\n') : String(result.text ?? '')).trim();
  }
  if (
    name.endsWith('.md') ||
    name.endsWith('.txt') ||
    name.endsWith('.markdown') ||
    file.type.startsWith('text/')
  ) {
    return (await file.text()).trim();
  }
  throw new Error('暂仅支持上传 PDF、Markdown (.md) 或纯文本 (.txt) 参考资料。');
}

export async function GET(req: NextRequest) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const plans = await listLessonPlans(ownerId);
      return NextResponse.json({ plans }, { headers: responseHeaders });
    } catch (error) {
      console.error('[lesson-prep GET]', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : '加载备课列表失败' },
        { status: 500, headers: responseHeaders },
      );
    }
  });
}

export async function POST(req: NextRequest) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const contentType = req.headers.get('content-type') ?? '';
      let topic = '';
      let subject = '通用学科';
      let gradeLevel = '高中';
      let durationMins = 45;
      let textbookVersion = '';
      let textbookVolume = '';
      let textbookChapter = '';
      let notes = '';
      let sourceMaterial = '';
      let mode: 'generate' | 'manual' = 'generate';
      let manualDraft: LessonPlanDraft | null = null;

      if (contentType.includes('multipart/form-data')) {
        const form = await req.formData();
        topic = String(form.get('topic') ?? '').trim();
        subject = String(form.get('subject') ?? '通用学科').trim() || '通用学科';
        gradeLevel = String(form.get('gradeLevel') ?? '高中').trim() || '高中';
        durationMins = Number(form.get('durationMins') ?? 45) || 45;
        textbookVersion = String(form.get('textbookVersion') ?? '').trim();
        textbookVolume = String(form.get('textbookVolume') ?? '').trim();
        textbookChapter = String(form.get('textbookChapter') ?? '').trim();
        notes = String(form.get('notes') ?? '').trim();
        sourceMaterial = String(form.get('sourceMaterial') ?? '').trim();

        const file = form.get('file');
        if (file instanceof File && file.size > 0) {
          const extracted = await extractUploadedFileText(file);
          sourceMaterial = [sourceMaterial, `【上传文件：${file.name}】\n${extracted}`]
            .filter(Boolean)
            .join('\n\n');
        }
      } else {
        const body = (await req.json()) as Record<string, unknown>;
        if (body.mode === 'manual' && body.draft && typeof body.draft === 'object') {
          mode = 'manual';
          manualDraft = body.draft as LessonPlanDraft;
        } else {
          topic = String(body.topic ?? '').trim();
          subject = String(body.subject ?? '通用学科').trim() || '通用学科';
          gradeLevel = String(body.gradeLevel ?? '高中').trim() || '高中';
          durationMins = Number(body.durationMins ?? 45) || 45;
          textbookVersion = String(body.textbookVersion ?? '').trim();
          textbookVolume = String(body.textbookVolume ?? '').trim();
          textbookChapter = String(body.textbookChapter ?? '').trim();
          notes = String(body.notes ?? '').trim();
          sourceMaterial = String(body.sourceMaterial ?? '').trim();
        }
      }

      if (mode === 'manual' && manualDraft) {
        const created = await createLessonPlan(manualDraft, ownerId);
        void recordTelemetryEvent(ownerId, 'lesson_created_manual', {
          subject: created.subject,
          gradeLevel: created.gradeLevel,
        });
        return NextResponse.json({ plan: created }, { status: 201, headers: responseHeaders });
      }

      if (!topic) {
        return NextResponse.json(
          { error: '请输入本节课的核心课题或知识点。' },
          { status: 400, headers: responseHeaders },
        );
      }

      // Rate-limit AI lesson generation to prevent public quota abuse (20/hour per owner/IP)
      const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
      const rl = checkRateLimit(`lesson-gen:${ownerId}:${ip}`, 20, 60 * 60 * 1000);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: `请求过于频繁，请 ${Math.ceil(rl.retryAfterSeconds / 60)} 分钟后再试。` },
          { status: 429, headers: responseHeaders },
        );
      }

      // Auto-inject durable Teacher Profile context (textbook version, class pain points, style)
      const profile = await getTeacherProfile(ownerId);
      const resolvedTextbookVersion = textbookVersion || profile.textbookVersion || '';
      const resolvedTextbookVolume = textbookVolume || (!textbookVersion ? profile.textbookVolume || '' : '');
      const profileBlock = formatTeacherProfilePromptBlock(profile);
      const enrichedNotes = [profileBlock, notes].filter(Boolean).join('\n\n');

      const generated = await generateLessonPlanWithArk({
        topic,
        subject,
        gradeLevel,
        durationMins,
        textbookVersion: resolvedTextbookVersion,
        textbookVolume: resolvedTextbookVolume,
        textbookChapter,
        notes: enrichedNotes,
        sourceMaterial,
      });
      const saved = await createLessonPlan(generated, ownerId);
      void recordTelemetryEvent(ownerId, 'lesson_generated', {
        subject: saved.subject,
        gradeLevel: saved.gradeLevel,
      });
      return NextResponse.json({ plan: saved }, { status: 201, headers: responseHeaders });
    } catch (error) {
      console.error('[lesson-prep POST]', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : '生成教案失败，请稍后重试。' },
        { status: 500, headers: responseHeaders },
      );
    }
  });
}
