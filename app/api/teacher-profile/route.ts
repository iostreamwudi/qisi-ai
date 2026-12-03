import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { withRequestOwner } from '@/lib/server/identity/with-owner';
import { getTeacherProfile, upsertTeacherProfile } from '@/lib/qisi/teacher-profile-db';
import type { TeacherProfile } from '@/lib/qisi/teacher-profile-types';
import { recordTelemetryEvent } from '@/lib/qisi/telemetry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    const profile = await getTeacherProfile(ownerId);
    return NextResponse.json({ profile }, { headers: responseHeaders });
  });
}

export async function PUT(req: NextRequest) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const body = (await req.json()) as Partial<TeacherProfile>;
      const profile = await upsertTeacherProfile(ownerId, body);
      void recordTelemetryEvent(ownerId, 'profile_saved', {
        subject: profile.subject,
        gradeLevel: profile.gradeLevel,
        textbookVersion: profile.textbookVersion,
      });
      return NextResponse.json({ profile }, { headers: responseHeaders });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : '保存教师档案失败' },
        { status: 500, headers: responseHeaders },
      );
    }
  });
}
