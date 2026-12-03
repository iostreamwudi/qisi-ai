import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { withRequestOwner } from '@/lib/server/identity/with-owner';
import { getTelemetrySummary, recordTelemetryEvent } from '@/lib/qisi/telemetry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_CLIENT_EVENTS = new Set([
  'lesson_exported_docx',
  'lesson_exported_md',
  'script_exported_docx',
  'script_copied',
  'courseware_launched_from_lesson',
  'lesson_opened_linked_courseware',
  'profile_opened',
]);

export async function GET(req: NextRequest) {
  return withRequestOwner(req, async (_owner, responseHeaders) => {
    const summary = await getTelemetrySummary();
    return NextResponse.json(summary, { headers: responseHeaders });
  });
}

export async function POST(req: NextRequest) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const body = (await req.json()) as { event?: string; payload?: Record<string, unknown> };
      const event = String(body.event ?? '').trim();
      if (!event || !ALLOWED_CLIENT_EVENTS.has(event)) {
        return NextResponse.json({ ok: false }, { status: 400, headers: responseHeaders });
      }
      await recordTelemetryEvent(ownerId, event, body.payload ?? {});
      return NextResponse.json({ ok: true }, { headers: responseHeaders });
    } catch {
      return NextResponse.json({ ok: false }, { status: 400, headers: responseHeaders });
    }
  });
}
