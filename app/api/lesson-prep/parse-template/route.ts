import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { withRequestOwner } from '@/lib/server/identity/with-owner';
import { parseSchoolDocxTemplate } from '@/lib/qisi/docx-and-vision-parser';
import { saveTeacherSchoolTemplate } from '@/lib/qisi/teacher-profile-db';
import { recordTelemetryEvent } from '@/lib/qisi/telemetry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_TEMPLATE_BYTES = 5 * 1024 * 1024;

export async function POST(req: NextRequest) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const form = await req.formData();
      const file = form.get('file');
      if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json(
          { error: '请选择本校空白或历史 Word (.docx) 教案模板文件。' },
          { status: 400, headers: responseHeaders },
        );
      }
      if (file.size > MAX_TEMPLATE_BYTES) {
        return NextResponse.json(
          { error: '模板文件不能超过 5MB。' },
          { status: 400, headers: responseHeaders },
        );
      }
      if (!file.name.toLowerCase().endsWith('.docx')) {
        return NextResponse.json(
          { error: '仅支持上传 .docx 格式的 Word 模板文件。' },
          { status: 400, headers: responseHeaders },
        );
      }

      const template = await parseSchoolDocxTemplate(await file.arrayBuffer(), file.name);
      const profile = await saveTeacherSchoolTemplate(ownerId, template);
      void recordTelemetryEvent(ownerId, 'school_template_uploaded', {
        headerCount: template.headerFields.length,
        sectionCount: template.sections.length,
      });
      return NextResponse.json({ template, profile }, { status: 200, headers: responseHeaders });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : '解析本校 Word 模板失败。' },
        { status: 400, headers: responseHeaders },
      );
    }
  });
}

export async function DELETE(req: NextRequest) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    const profile = await saveTeacherSchoolTemplate(ownerId, null);
    return NextResponse.json({ ok: true, profile }, { status: 200, headers: responseHeaders });
  });
}
