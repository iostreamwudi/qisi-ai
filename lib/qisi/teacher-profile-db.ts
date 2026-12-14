import 'server-only';

import { Pool } from 'pg';
import { nanoid } from 'nanoid';
import {
  buildPresetLabel,
  EMPTY_TEACHER_PROFILE,
  type TeacherProfile,
  type TeachingPreset,
} from './teacher-profile-types';
import { inferStageFromSubjectOrGrade } from './textbook-catalog';
import {
  normalizeClassDifficulty,
  type ClassDifficultyId,
  type SchoolDocxTemplate,
} from './k12-production-specs';

const globalForQisiPg = globalThis as typeof globalThis & {
  __qisiLessonPool?: Pool;
  __qisiProfileSchemaReady?: Promise<void>;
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

async function ensureProfileSchema(): Promise<Pool | null> {
  const pool = getPool();
  if (!pool) return null;
  if (!globalForQisiPg.__qisiProfileSchemaReady) {
    globalForQisiPg.__qisiProfileSchemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS qisi_teacher_profiles (
          owner_id TEXT PRIMARY KEY,
          display_name TEXT NOT NULL DEFAULT '',
          subject TEXT NOT NULL DEFAULT '',
          grade_level TEXT NOT NULL DEFAULT '',
          textbook_version TEXT NOT NULL DEFAULT '',
          textbook_volume TEXT NOT NULL DEFAULT '',
          class_profile TEXT NOT NULL DEFAULT '',
          teaching_style TEXT NOT NULL DEFAULT '',
          active_preset_id TEXT NOT NULL DEFAULT '',
          presets JSONB NOT NULL DEFAULT '[]'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(
        `ALTER TABLE qisi_teacher_profiles ADD COLUMN IF NOT EXISTS textbook_volume TEXT NOT NULL DEFAULT '';`,
      );
      await pool.query(
        `ALTER TABLE qisi_teacher_profiles ADD COLUMN IF NOT EXISTS active_preset_id TEXT NOT NULL DEFAULT '';`,
      );
      await pool.query(
        `ALTER TABLE qisi_teacher_profiles ADD COLUMN IF NOT EXISTS presets JSONB NOT NULL DEFAULT '[]'::jsonb;`,
      );
      await pool.query(
        `ALTER TABLE qisi_teacher_profiles ADD COLUMN IF NOT EXISTS class_difficulty TEXT NOT NULL DEFAULT 'standard';`,
      );
      await pool.query(
        `ALTER TABLE qisi_teacher_profiles ADD COLUMN IF NOT EXISTS school_template JSONB;`,
      );
    })().catch((err) => {
      globalForQisiPg.__qisiProfileSchemaReady = undefined;
      throw err;
    });
  }
  await globalForQisiPg.__qisiProfileSchemaReady;
  return pool;
}

interface ProfileRow {
  owner_id: string;
  display_name: string;
  subject: string;
  grade_level: string;
  textbook_version: string;
  textbook_volume?: string | null;
  class_profile: string;
  teaching_style: string;
  active_preset_id?: string | null;
  presets?: unknown;
  class_difficulty?: string | null;
  school_template?: unknown;
  updated_at: Date | string;
}

const clean = (v: unknown, max = 300) => String(v ?? '').trim().slice(0, max);

function normalizePresets(raw: unknown): TeachingPreset[] {
  if (!Array.isArray(raw)) return [];
  const out: TeachingPreset[] = [];
  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const subject = clean(obj.subject, 40);
    const gradeLevel = clean(obj.gradeLevel, 40);
    const textbookVersion = clean(obj.textbookVersion, 80);
    const textbookVolume = clean(obj.textbookVolume, 60);
    const stage = clean(obj.stage, 20) || inferStageFromSubjectOrGrade(subject, gradeLevel);
    const preset: TeachingPreset = {
      id: clean(obj.id, 40) || `tp_${nanoid(6)}`,
      label:
        clean(obj.label, 80) ||
        buildPresetLabel({ subject, gradeLevel, textbookVersion }),
      stage,
      subject,
      gradeLevel,
      textbookVersion,
      textbookVolume,
      classProfile: clean(obj.classProfile, 500),
      teachingStyle: clean(obj.teachingStyle, 200),
    };
    out.push(preset);
  }
  return out;
}

function mapProfileRow(row: ProfileRow): TeacherProfile {
  let presets = normalizePresets(row.presets);
  let activePresetId = clean(row.active_preset_id, 40);

  // Backfill legacy single-profile rows into a first preset automatically
  if (
    presets.length === 0 &&
    (row.subject || row.grade_level || row.textbook_version || row.class_profile || row.teaching_style)
  ) {
    const legacy: TeachingPreset = {
      id: 'tp_default',
      label: buildPresetLabel({
        subject: row.subject,
        gradeLevel: row.grade_level,
        textbookVersion: row.textbook_version,
      }),
      stage: inferStageFromSubjectOrGrade(row.subject, row.grade_level),
      subject: row.subject ?? '',
      gradeLevel: row.grade_level ?? '',
      textbookVersion: row.textbook_version ?? '',
      textbookVolume: row.textbook_volume ?? '',
      classProfile: row.class_profile ?? '',
      teachingStyle: row.teaching_style ?? '',
    };
    presets = [legacy];
    activePresetId = legacy.id;
  }

  const active = presets.find((p) => p.id === activePresetId) ?? presets[0];
  const schoolTemplate =
    row.school_template && typeof row.school_template === 'object'
      ? (row.school_template as SchoolDocxTemplate)
      : null;

  return {
    displayName: row.display_name ?? '',
    subject: active ? active.subject : (row.subject ?? ''),
    gradeLevel: active ? active.gradeLevel : (row.grade_level ?? ''),
    textbookVersion: active ? active.textbookVersion : (row.textbook_version ?? ''),
    textbookVolume: active ? active.textbookVolume : (row.textbook_volume ?? ''),
    classProfile: active ? active.classProfile : (row.class_profile ?? ''),
    teachingStyle: active ? active.teachingStyle : (row.teaching_style ?? ''),
    classDifficulty: normalizeClassDifficulty(
      active?.classDifficulty ?? row.class_difficulty ?? 'standard',
    ),
    schoolTemplate,
    activePresetId: active ? active.id : activePresetId,
    presets,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function getTeacherProfile(ownerId: string): Promise<TeacherProfile> {
  if (!ownerId) return EMPTY_TEACHER_PROFILE;
  try {
    const pool = await ensureProfileSchema();
    if (!pool) return EMPTY_TEACHER_PROFILE;
    const res = await pool.query<ProfileRow>(
      `SELECT * FROM qisi_teacher_profiles WHERE owner_id = $1`,
      [ownerId],
    );
    const row = res.rows[0];
    if (!row) return EMPTY_TEACHER_PROFILE;
    return mapProfileRow(row);
  } catch (err) {
    console.warn('[qisi teacher-profile] failed to load:', err);
    return EMPTY_TEACHER_PROFILE;
  }
}

export async function upsertTeacherProfile(
  ownerId: string,
  input: Partial<TeacherProfile>,
): Promise<TeacherProfile> {
  const pool = await ensureProfileSchema();
  if (!pool) {
    throw new Error('DATABASE_URL 未配置，无法保存教师备课档案。');
  }

  let presets = input.presets ? normalizePresets(input.presets) : [];
  let activePresetId = clean(input.activePresetId, 40);

  if (presets.length === 0) {
    const subject = clean(input.subject, 40);
    const gradeLevel = clean(input.gradeLevel, 40);
    const textbookVersion = clean(input.textbookVersion, 80);
    const textbookVolume = clean(input.textbookVolume, 60);
    const classProfile = clean(input.classProfile, 500);
    const teachingStyle = clean(input.teachingStyle, 200);
    if (subject || gradeLevel || textbookVersion || textbookVolume || classProfile || teachingStyle) {
      const single: TeachingPreset = {
        id: activePresetId || 'tp_default',
        label: buildPresetLabel({ subject, gradeLevel, textbookVersion }),
        stage: inferStageFromSubjectOrGrade(subject, gradeLevel),
        subject,
        gradeLevel,
        textbookVersion,
        textbookVolume,
        classProfile,
        teachingStyle,
      };
      presets = [single];
      activePresetId = single.id;
    }
  }

  const active = presets.find((p) => p.id === activePresetId) ?? presets[0];
  const resolvedSubject = active ? active.subject : clean(input.subject, 40);
  const resolvedGrade = active ? active.gradeLevel : clean(input.gradeLevel, 40);
  const resolvedVersion = active ? active.textbookVersion : clean(input.textbookVersion, 80);
  const resolvedVolume = active ? active.textbookVolume : clean(input.textbookVolume, 60);
  const resolvedClass = active ? active.classProfile : clean(input.classProfile, 500);
  const resolvedStyle = active ? active.teachingStyle : clean(input.teachingStyle, 200);
  const resolvedActiveId = active ? active.id : activePresetId;
  const resolvedDifficulty: ClassDifficultyId = normalizeClassDifficulty(
    active?.classDifficulty ?? input.classDifficulty,
  );
  const hasSchoolTemplate = input.schoolTemplate !== undefined;

  const res = await pool.query<ProfileRow>(
    `INSERT INTO qisi_teacher_profiles (
      owner_id, display_name, subject, grade_level, textbook_version, textbook_volume,
      class_profile, teaching_style, active_preset_id, presets, class_difficulty, school_template, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12::jsonb, NOW())
    ON CONFLICT (owner_id) DO UPDATE SET
      display_name = EXCLUDED.display_name,
      subject = EXCLUDED.subject,
      grade_level = EXCLUDED.grade_level,
      textbook_version = EXCLUDED.textbook_version,
      textbook_volume = EXCLUDED.textbook_volume,
      class_profile = EXCLUDED.class_profile,
      teaching_style = EXCLUDED.teaching_style,
      active_preset_id = EXCLUDED.active_preset_id,
      presets = EXCLUDED.presets,
      class_difficulty = EXCLUDED.class_difficulty,
      school_template = CASE WHEN $13::boolean THEN EXCLUDED.school_template ELSE qisi_teacher_profiles.school_template END,
      updated_at = NOW()
    RETURNING *`,
    [
      ownerId,
      clean(input.displayName, 40),
      resolvedSubject,
      resolvedGrade,
      resolvedVersion,
      resolvedVolume,
      resolvedClass,
      resolvedStyle,
      resolvedActiveId,
      JSON.stringify(presets),
      resolvedDifficulty,
      hasSchoolTemplate && input.schoolTemplate ? JSON.stringify(input.schoolTemplate) : null,
      hasSchoolTemplate,
    ],
  );
  return mapProfileRow(res.rows[0]);
}

export async function saveTeacherSchoolTemplate(
  ownerId: string,
  template: SchoolDocxTemplate | null,
): Promise<TeacherProfile> {
  const existing = await getTeacherProfile(ownerId);
  return upsertTeacherProfile(ownerId, {
    ...existing,
    schoolTemplate: template,
  });
}

/**
 * Auto-remember textbook selection into the teacher's profile when they confirm
 * a textbook during chat (Q10):
 * - If active profile has no textbook set yet, fills it in cleanly.
 * - Or if explicitly asked to save a new preset (e.g. different subject/grade), adds/updates a preset.
 */
export async function rememberTeacherTextbook(
  ownerId: string,
  opts: {
    subject?: string;
    gradeLevel?: string;
    textbookVersion: string;
    textbookVolume?: string;
    forceAddPreset?: boolean;
  },
): Promise<{ saved: boolean; profile: TeacherProfile }> {
  const existing = await getTeacherProfile(ownerId);
  const version = clean(opts.textbookVersion, 80);
  if (!version) return { saved: false, profile: existing };

  const subject = clean(opts.subject, 40) || existing.subject;
  const gradeLevel = clean(opts.gradeLevel, 40) || existing.gradeLevel;
  const volume = clean(opts.textbookVolume, 60);

  // If teacher has no textbook configured yet, seamlessly populate their primary preset!
  if (!existing.textbookVersion.trim()) {
    const currentPresets = [...(existing.presets ?? [])];
    const first: TeachingPreset = {
      id: currentPresets[0]?.id || 'tp_default',
      label: buildPresetLabel({ subject, gradeLevel, textbookVersion: version }),
      stage: inferStageFromSubjectOrGrade(subject, gradeLevel),
      subject,
      gradeLevel,
      textbookVersion: version,
      textbookVolume: volume,
      classProfile: existing.classProfile,
      teachingStyle: existing.teachingStyle,
    };
    const nextPresets = currentPresets.length > 0 ? [first, ...currentPresets.slice(1)] : [first];
    const updated = await upsertTeacherProfile(ownerId, {
      ...existing,
      activePresetId: first.id,
      presets: nextPresets,
    });
    return { saved: true, profile: updated };
  }

  if (!opts.forceAddPreset) {
    return { saved: false, profile: existing };
  }

  // Explicitly save/switch a preset matching subject+grade or add new one
  const currentPresets = [...(existing.presets ?? [])];
  const matchIdx = currentPresets.findIndex(
    (p) => p.subject === subject && p.gradeLevel === gradeLevel,
  );
  const nextPreset: TeachingPreset = {
    id: matchIdx >= 0 ? currentPresets[matchIdx].id : `tp_${nanoid(6)}`,
    label: buildPresetLabel({ subject, gradeLevel, textbookVersion: version }),
    stage: inferStageFromSubjectOrGrade(subject, gradeLevel),
    subject,
    gradeLevel,
    textbookVersion: version,
    textbookVolume: volume,
    classProfile: matchIdx >= 0 ? currentPresets[matchIdx].classProfile : existing.classProfile,
    teachingStyle: matchIdx >= 0 ? currentPresets[matchIdx].teachingStyle : existing.teachingStyle,
  };
  if (matchIdx >= 0) {
    currentPresets[matchIdx] = nextPreset;
  } else {
    currentPresets.push(nextPreset);
  }
  const updated = await upsertTeacherProfile(ownerId, {
    ...existing,
    activePresetId: nextPreset.id,
    presets: currentPresets,
  });
  return { saved: true, profile: updated };
}
