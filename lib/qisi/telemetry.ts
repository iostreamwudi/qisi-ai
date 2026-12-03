import 'server-only';

import { Pool } from 'pg';

const globalForQisiPg = globalThis as typeof globalThis & {
  __qisiLessonPool?: Pool;
  __qisiTelemetrySchemaReady?: Promise<void>;
};

function getPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!globalForQisiPg.__qisiLessonPool) {
    globalForQisiPg.__qisiLessonPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 6,
      idleTimeoutMillis: 30_000,
    });
  }
  return globalForQisiPg.__qisiLessonPool;
}

async function ensureTelemetrySchema(): Promise<Pool | null> {
  const pool = getPool();
  if (!pool) return null;
  if (!globalForQisiPg.__qisiTelemetrySchemaReady) {
    globalForQisiPg.__qisiTelemetrySchemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS qisi_telemetry_events (
          id BIGSERIAL PRIMARY KEY,
          owner_id TEXT NOT NULL DEFAULT '',
          event_name TEXT NOT NULL,
          payload JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_qisi_telemetry_event_time
          ON qisi_telemetry_events (event_name, created_at DESC);
      `);
    })().catch((err) => {
      globalForQisiPg.__qisiTelemetrySchemaReady = undefined;
      throw err;
    });
  }
  await globalForQisiPg.__qisiTelemetrySchemaReady;
  return pool;
}

export async function recordTelemetryEvent(
  ownerId: string,
  eventName: string,
  payload: Record<string, unknown> = {},
): Promise<void> {
  try {
    const pool = await ensureTelemetrySchema();
    if (!pool) return;
    await pool.query(
      `INSERT INTO qisi_telemetry_events (owner_id, event_name, payload) VALUES ($1, $2, $3::jsonb)`,
      [ownerId || 'anonymous', eventName.slice(0, 80), JSON.stringify(payload)],
    );
  } catch (err) {
    console.warn('[qisi telemetry] failed to log event:', err);
  }
}

export async function getTelemetrySummary(): Promise<{
  totalEvents: number;
  last7DaysByEvent: Record<string, number>;
  allTimeByEvent: Record<string, number>;
  uniqueOwners7d: number;
}> {
  const pool = await ensureTelemetrySchema();
  if (!pool) {
    return { totalEvents: 0, last7DaysByEvent: {}, allTimeByEvent: {}, uniqueOwners7d: 0 };
  }
  const [allRes, weekRes, ownersRes] = await Promise.all([
    pool.query<{ event_name: string; cnt: string }>(
      `SELECT event_name, COUNT(*)::text AS cnt FROM qisi_telemetry_events GROUP BY event_name`,
    ),
    pool.query<{ event_name: string; cnt: string }>(
      `SELECT event_name, COUNT(*)::text AS cnt FROM qisi_telemetry_events
       WHERE created_at >= NOW() - INTERVAL '7 days' GROUP BY event_name`,
    ),
    pool.query<{ cnt: string }>(
      `SELECT COUNT(DISTINCT owner_id)::text AS cnt FROM qisi_telemetry_events
       WHERE created_at >= NOW() - INTERVAL '7 days'`,
    ),
  ]);
  const allTimeByEvent: Record<string, number> = {};
  let totalEvents = 0;
  for (const r of allRes.rows) {
    const n = Number(r.cnt);
    allTimeByEvent[r.event_name] = n;
    totalEvents += n;
  }
  const last7DaysByEvent: Record<string, number> = {};
  for (const r of weekRes.rows) {
    last7DaysByEvent[r.event_name] = Number(r.cnt);
  }
  return {
    totalEvents,
    last7DaysByEvent,
    allTimeByEvent,
    uniqueOwners7d: Number(ownersRes.rows[0]?.cnt ?? '0'),
  };
}
