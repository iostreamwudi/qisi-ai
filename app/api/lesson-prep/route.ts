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
import {
  extractDocxTextFromBuffer,
  extractImageContentWithArkVision,
} from '@/lib/qisi/docx-and-vision-parser';
import {
  normalizeClassDifficulty,
  type ClassDifficultyId,
  type UploadedMaterialIntent,
} from '@/lib/qisi/k12-production-specs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function normalizeIntent(raw: unknown): UploadedMaterialIntent {
  if (raw === 'textbook_page' || raw === 'must_teach_question' || raw === 'reference') return raw;
  return 'reference';
}

async function extractUploadedFileText(
  file: File,
  intent: UploadedMaterialIntent,
): Promise<{ text: string; isTextbookVisual: boolean }> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('参考文件大小不能超过 10MB。');
  }
  const name = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();

  // 1. Word .docx (old lesson plans, question banks, teaching guides)
  if (
    name.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const buf = await file.arrayBuffer();
    const text = await extractDocxTextFromBuffer(buf);
    return { text, isTextbookVisual: intent === 'textbook_page' };
  }

  // 2. Textbook page photos / Olympiad question screenshots (multimodal vision OCR)
  if (
    mime.startsWith('image/') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.png') ||
    name.endsWith('.webp')
  ) {
    const buf = Buffer.from(await file.arrayBuffer());
    const safeMime = mime.startsWith('image/') ? mime : name.endsWith('.png') ? 'image/png' : 'image/jpeg';
    const dataUrl = `data:${safeMime};base64,${buf.toString('base64')}`;
    const text = await extractImageContentWithArkVision({
      dataUrl,
      intent,
      fileName: file.name,
    });
    return { text, isTextbookVisual: intent === 'textbook_page' };
  }

  // 3. PDF
  if (name.endsWith('.pdf') || mime === 'application/pdf') {
    const arrayBuffer = await file.arrayBuffer();
    const result = await extractText(new Uint8Array(arrayBuffer), { mergePages: true });
    const text = (Array.isArray(result.text) ? result.text.join('\n') : String(result.text ?? '')).trim();
    return { text, isTextbookVisual: intent === 'textbook_page' };
  }

  // 4. Markdown / Plain text
  if (
    name.endsWith('.md') ||
    name.endsWith('.txt') ||
    name.endsWith('.markdown') ||
    mime.startsWith('text/')
  ) {
    return { text: (await file.text()).trim(), isTextbookVisual: intent === 'textbook_page' };
  }

  throw new Error('支持上传 Word (.docx)、PDF、课本/题目照片 (.jpg/.png/.webp)、Markdown (.md) 或文本 (.txt)。');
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
      let classDifficulty: ClassDifficultyId | undefined;
      let materialIntent: UploadedMaterialIntent = 'reference';
      let hasTextbookPhotoOrPdf = false;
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
        const rawDiff = String(form.get('classDifficulty') ?? '').trim();
        if (rawDiff) classDifficulty = normalizeClassDifficulty(rawDiff);
        materialIntent = normalizeIntent(form.get('materialIntent'));
        notes = String(form.get('notes') ?? '').trim();
        sourceMaterial = String(form.get('sourceMaterial') ?? '').trim();

        const intentTag =
          materialIntent === 'textbook_page'
            ? '课本原页第一真源'
            : materialIntent === 'must_teach_question'
              ? '原题必讲'
              : '参考资料';

        // Support single `file` or multiple `files`
        const uploadedFiles: File[] = [];
        for (const entry of [...form.getAll('file'), ...form.getAll('files')]) {
          if (entry instanceof File && entry.size > 0) uploadedFiles.push(entry);
        }
        for (const file of uploadedFiles.slice(0, 4)) {
          const { text, isTextbookVisual } = await extractUploadedFileText(file, materialIntent);
          if (isTextbookVisual) hasTextbookPhotoOrPdf = true;
          sourceMaterial = [sourceMaterial, `【${intentTag} · ${file.name}】\n${text}`]
            .filter(Boolean)
            .join('\n\n');
        }

        // Also support Ctrl+V pasted image data URL
        const pastedImg = String(form.get('pastedImageDataUrl') ?? '').trim();
        if (pastedImg.startsWith('data:image/')) {
          const ocrText = await extractImageContentWithArkVision({
            dataUrl: pastedImg,
            intent: materialIntent,
            fileName: 'pasted-image',
          });
          if (materialIntent === 'textbook_page') hasTextbookPhotoOrPdf = true;
          sourceMaterial = [sourceMaterial, `【${intentTag} · 粘贴截图识别】\n${ocrText}`]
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
          if (typeof body.classDifficulty === 'string' && body.classDifficulty.trim()) {
            classDifficulty = normalizeClassDifficulty(body.classDifficulty);
          }
          materialIntent = normalizeIntent(body.materialIntent);
          notes = String(body.notes ?? '').trim();
          sourceMaterial = String(body.sourceMaterial ?? '').trim();

          const pastedImg =
            typeof body.pastedImageDataUrl === 'string' ? body.pastedImageDataUrl.trim() : '';
          if (pastedImg.startsWith('data:image/')) {
            const ocrText = await extractImageContentWithArkVision({
              dataUrl: pastedImg,
              intent: materialIntent,
              fileName: 'pasted-image',
            });
            if (materialIntent === 'textbook_page') hasTextbookPhotoOrPdf = true;
            const intentTag =
              materialIntent === 'textbook_page'
                ? '课本原页第一真源'
                : materialIntent === 'must_teach_question'
                  ? '原题必讲'
                  : '参考资料';
            sourceMaterial = [sourceMaterial, `【${intentTag} · 粘贴截图识别】\n${ocrText}`]
              .filter(Boolean)
              .join('\n\n');
          }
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

      // Auto-inject durable Teacher Profile context (textbook version, difficulty, class pain points, style)
      const profile = await getTeacherProfile(ownerId);
      const resolvedTextbookVersion = textbookVersion || profile.textbookVersion || '';
      const resolvedTextbookVolume =
        textbookVolume || (!textbookVersion ? profile.textbookVolume || '' : '');
      const resolvedDifficulty = classDifficulty ?? profile.classDifficulty ?? 'standard';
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
        classDifficulty: resolvedDifficulty,
        materialIntent,
        hasTextbookPhotoOrPdf,
        notes: enrichedNotes,
        sourceMaterial,
      });
      const saved = await createLessonPlan(generated, ownerId);
      void recordTelemetryEvent(ownerId, 'lesson_generated', {
        subject: saved.subject,
        gradeLevel: saved.gradeLevel,
        classDifficulty: resolvedDifficulty,
        materialIntent,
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
