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
    '## 教师备课档案（长期记忆 · 严格学段+学科双匹配）',
    '以下是这位老师预设的授课背景与默认教材配置，请严格遵守【学段 + 学科双重匹配铁律】：',
    '1. **仅当本次需求的「学段（小学/初中/高中）」与「学科」同时完全匹配档案（或下方任一已保存配置）**、且本次提问未另行指定教材时，才静默沿用该配置中的教材版本与册次，并在回复中注明「已按您的备课档案采用 XX 版」。',
    '2. **一旦本次提问跨了学段（例如档案是小学一年级数学，但本次要备高中数学/初中数学）或切换了未覆盖学科，必须彻底忽略不匹配的档案与册次！** 完全以本次提问的学段与学科为准（若未指明教材，按本次学段+学科弹出对应新版教材的 `ask_user` 卡片确认，绝不允许把小学/他学段的年级册次张冠李戴带入本次备课）。',
    ...lines,
  ].join('\n');
}
