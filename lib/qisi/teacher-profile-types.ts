import { UNIVERSAL_TEXTBOOK } from './textbook-catalog';
import {
  CLASS_DIFFICULTY_SPECS,
  normalizeClassDifficulty,
  type ClassDifficultyId,
  type SchoolDocxTemplate,
} from './k12-production-specs';

export interface TeachingPreset {
  readonly id: string;
  readonly label: string;
  readonly stage: string;
  readonly subject: string;
  readonly gradeLevel: string;
  readonly textbookVersion: string;
  readonly textbookVolume: string;
  readonly classProfile: string;
  readonly teachingStyle: string;
  readonly classDifficulty?: ClassDifficultyId;
}

export interface TeacherProfile {
  readonly displayName: string;
  readonly subject: string;
  readonly gradeLevel: string;
  readonly textbookVersion: string;
  readonly textbookVolume?: string;
  readonly classProfile: string;
  readonly teachingStyle: string;
  readonly classDifficulty?: ClassDifficultyId;
  readonly schoolTemplate?: SchoolDocxTemplate | null;
  readonly activePresetId?: string;
  readonly presets?: readonly TeachingPreset[];
  readonly updatedAt?: string;
}

export const EMPTY_TEACHER_PROFILE: TeacherProfile = {
  displayName: '',
  subject: '',
  gradeLevel: '',
  textbookVersion: '',
  textbookVolume: '',
  classProfile: '',
  teachingStyle: '',
  classDifficulty: 'standard',
  schoolTemplate: null,
  activePresetId: '',
  presets: [],
};

export function hasTeacherProfileContent(profile: TeacherProfile | null | undefined): boolean {
  if (!profile) return false;
  return Boolean(
    profile.subject.trim() ||
      profile.gradeLevel.trim() ||
      profile.textbookVersion.trim() ||
      (profile.textbookVolume ?? '').trim() ||
      profile.classProfile.trim() ||
      profile.teachingStyle.trim() ||
      (profile.presets && profile.presets.length > 0),
  );
}

export function buildPresetLabel(p: Partial<TeachingPreset>): string {
  const parts = [
    p.gradeLevel?.trim(),
    p.subject?.trim(),
    p.textbookVersion?.trim()?.replace(/（[^）]*）/g, ''),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : '未命名授课配置';
}

/**
 * Formats a teacher's durable teaching profile into a clean, bounded context
 * block for AI lesson planning and slide/script generation.
 */
export function formatTeacherProfilePromptBlock(profile: TeacherProfile | null | undefined): string {
  if (!hasTeacherProfileContent(profile) || !profile) return '';
  const lines: string[] = [];
  if (profile.displayName.trim()) lines.push(`- 教师称呼：${profile.displayName.trim()}`);
  if (profile.subject.trim()) lines.push(`- 当前常任学科：${profile.subject.trim()}`);
  if (profile.gradeLevel.trim()) lines.push(`- 当前任教学段/年级：${profile.gradeLevel.trim()}`);
  if (profile.textbookVersion.trim()) {
    const vol = profile.textbookVolume?.trim();
    lines.push(
      `- 当前默认教材版本：${profile.textbookVersion.trim()}${vol ? `（${vol}）` : ''}`,
    );
  }
  if (profile.classProfile.trim()) lines.push(`- 班级学情画像：${profile.classProfile.trim()}`);
  if (profile.classDifficulty && profile.classDifficulty !== 'standard') {
    const diffSpec = CLASS_DIFFICULTY_SPECS[normalizeClassDifficulty(profile.classDifficulty)];
    lines.push(`- 默认授课班型难度：${diffSpec.label}（${diffSpec.summary}）`);
  }
  if (profile.teachingStyle.trim()) lines.push(`- 偏好授课风格：${profile.teachingStyle.trim()}`);

  const otherPresets = (profile.presets ?? []).filter(
    (p) => p.id !== profile.activePresetId && (p.subject.trim() || p.textbookVersion.trim()),
  );
  if (otherPresets.length > 0) {
    lines.push(
      `- 教师其他已保存授课配置：${otherPresets
        .map(
          (p) =>
            `${p.subject || '未指定学科'}/${p.gradeLevel || '未指定年级'}/${p.textbookVersion || UNIVERSAL_TEXTBOOK}${p.textbookVolume ? `(${p.textbookVolume})` : ''}`,
        )
        .join('；')}`,
    );
  }

  if (lines.length === 0) return '';
  return [
    '## 教师备课档案（长期记忆 · 档案优先免打扰）',
    '以下是这位老师预设的授课背景与默认教材配置：当本次提问未另行指定教材且学科匹配时，请直接默认沿用档案中的教材版本与册次，并在回复中简明注明「已按您的备课档案采用 XX 版」，不要重复打扰追问；若提问明确指定了其他教材或切换了档案未覆盖的学科，则按本次需求处理。',
    ...lines,
  ].join('\n');
}
