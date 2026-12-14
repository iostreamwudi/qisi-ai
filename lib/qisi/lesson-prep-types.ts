import {
  buildTextbookPedagogyPrompt,
  formatTextbookFullLabel,
  normalizeTextbookVersion,
} from './textbook-catalog';
import {
  buildClassDifficultyPrompt,
  buildTextbookAnchorPrompt,
  type ClassDifficultyId,
} from './k12-production-specs';

export interface LessonSubskill {
  readonly id: string;
  readonly name: string;
  readonly difficulty: '基础' | '进阶' | '拓展';
  readonly coreConcept: string;
  readonly commonMisconception: string;
  readonly hingeQuestion: string;
}

export interface LessonStage {
  readonly stage: string;
  readonly duration: string;
  readonly teacherAction: string;
  readonly studentActivity: string;
  readonly keyQuestion: string;
}

export interface DifferentiationTier {
  readonly target: string;
  readonly scaffold: string;
  readonly task: string;
}

export interface LessonDifferentiation {
  readonly foundation: DifferentiationTier;
  readonly standard: DifferentiationTier;
  readonly advanced: DifferentiationTier;
}

export type LessonCustomBlockType =
  | 'blackboard'
  | 'exercise'
  | 'checklist'
  | 'table'
  | 'callout'
  | 'homework'
  | 'richtext';

export interface LessonChecklistItem {
  readonly id: string;
  readonly text: string;
  readonly checked: boolean;
}

export type CalloutTone = 'keypoint' | 'difficulty' | 'warning' | 'reflection';

export interface LessonCustomBlock {
  readonly id: string;
  readonly type: LessonCustomBlockType;
  readonly title: string;
  /** richtext / callout / blackboard main area */
  readonly content?: string;
  /** blackboard secondary (scratch/example) area */
  readonly sideContent?: string;
  /** callout semantic tone */
  readonly tone?: CalloutTone;
  /** checklist items */
  readonly items?: readonly LessonChecklistItem[];
  /** table columns & rows */
  readonly columns?: readonly string[];
  readonly rows?: readonly (readonly string[])[];
  /** exercise fields */
  readonly question?: string;
  readonly answer?: string;
  readonly hint?: string;
  readonly difficulty?: '基础' | '提升' | '挑战';
  /** homework tiered fields */
  readonly requiredTask?: string;
  readonly optionalTask?: string;
  readonly extensionTask?: string;
}

export interface LessonPlanRecord {
  readonly id: string;
  readonly title: string;
  readonly subject: string;
  readonly gradeLevel: string;
  readonly durationMins: number;
  readonly textbookVersion?: string;
  readonly textbookVolume?: string;
  readonly textbookChapter?: string;
  readonly sourceMaterial: string;
  readonly learningObjectives: readonly string[];
  readonly subskills: readonly LessonSubskill[];
  readonly lessonStages: readonly LessonStage[];
  readonly differentiation: LessonDifferentiation;
  readonly socraticGuidelines: string;
  readonly customBlocks: readonly LessonCustomBlock[];
  readonly ownerId?: string;
  readonly isTemplate?: boolean;
  readonly linkedSessionId?: string;
  readonly linkedStageId?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LessonPlanDraft {
  readonly title: string;
  readonly subject: string;
  readonly gradeLevel: string;
  readonly durationMins: number;
  readonly textbookVersion?: string;
  readonly textbookVolume?: string;
  readonly textbookChapter?: string;
  readonly sourceMaterial?: string;
  readonly learningObjectives: readonly string[];
  readonly subskills: readonly LessonSubskill[];
  readonly lessonStages: readonly LessonStage[];
  readonly differentiation: LessonDifferentiation;
  readonly socraticGuidelines: string;
  readonly customBlocks?: readonly LessonCustomBlock[];
  readonly linkedSessionId?: string;
  readonly linkedStageId?: string;
}

function formatCustomBlockText(block: LessonCustomBlock, idx: number): string {
  const header = `### 补充模块 ${idx + 1}：${block.title}`;
  switch (block.type) {
    case 'blackboard':
      return [
        header + '（板书设计）',
        `- 主板书区：\n${block.content || '（无）'}`,
        block.sideContent ? `- 副板书/例题演算区：\n${block.sideContent}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    case 'exercise':
      return [
        `${header}（随堂例题 · ${block.difficulty ?? '提升'}）`,
        `- 题目：${block.question || ''}`,
        block.hint ? `- 易错点/点拨：${block.hint}` : '',
        block.answer ? `- 解析与参考答案：${block.answer}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    case 'checklist':
      return [
        header + '（教具与课前准备）',
        ...(block.items ?? []).map((it) => `- [${it.checked ? 'x' : ' '}] ${it.text}`),
      ].join('\n');
    case 'table': {
      const cols = block.columns ?? [];
      const rows = block.rows ?? [];
      if (cols.length === 0) return header;
      const mdHead = `| ${cols.join(' | ')} |`;
      const mdSep = `| ${cols.map(() => '---').join(' | ')} |`;
      const mdRows = rows.map((r) => `| ${cols.map((_, ci) => r[ci] ?? '').join(' | ')} |`);
      return [header, '', mdHead, mdSep, ...mdRows].join('\n');
    }
    case 'callout': {
      const toneMap: Record<CalloutTone, string> = {
        keypoint: '教学重点',
        difficulty: '教学难点',
        warning: '易错警示',
        reflection: '教后反思',
      };
      const label = toneMap[block.tone ?? 'keypoint'];
      return `${header}（${label}）\n> ${String(block.content ?? '').replace(/\n/g, '\n> ')}`;
    }
    case 'homework':
      return [
        header + '（分层课后作业）',
        block.requiredTask ? `- **必做巩固**：${block.requiredTask}` : '',
        block.optionalTask ? `- **选做提升**：${block.optionalTask}` : '',
        block.extensionTask ? `- **实践拓展**：${block.extensionTask}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    case 'richtext':
    default:
      return `${header}\n${block.content || ''}`;
  }
}

/**
 * Compiles a finalized teacher lesson plan into a pure single-teacher
 * courseware & verbatim teaching script prompt for Qisi AI's workbench.
 */
export function buildClassroomPromptFromLesson(plan: LessonPlanRecord): string {
  const objectives = plan.learningObjectives.map((item, idx) => `${idx + 1}. ${item}`).join('\n');
  const subskills = plan.subskills
    .map(
      (s, idx) =>
        `${idx + 1}. 【${s.name}】（${s.difficulty}）\n   - 核心要点：${s.coreConcept}\n   - 学生常见迷思：${s.commonMisconception}\n   - 课堂枢纽追问：${s.hingeQuestion}`,
    )
    .join('\n');
  const stages = plan.lessonStages
    .map(
      (st, idx) =>
        `${idx + 1}. ${st.stage}（${st.duration}）：教师策略——${st.teacherAction}；学生活动——${st.studentActivity}；关键设问——${st.keyQuestion}`,
    )
    .join('\n');

  const customBlocksSection =
    plan.customBlocks && plan.customBlocks.length > 0
      ? [
          '',
          '## 六、教师自定义补充模块与教学控件（请一并融入课件页与教师逐字授课稿）',
          ...plan.customBlocks.map((b, i) => formatCustomBlockText(b, i)),
        ]
      : [];

  const textbookLabel = formatTextbookFullLabel(plan);
  const textbookGuidance = buildTextbookPedagogyPrompt({
    textbookVersion: plan.textbookVersion,
    textbookVolume: plan.textbookVolume,
    textbookChapter: plan.textbookChapter,
    subject: plan.subject,
    gradeLevel: plan.gradeLevel,
  });
  const anchorMeta = buildTextbookAnchorPrompt({
    subject: plan.subject,
    topic: plan.title,
    textbookChapter: plan.textbookChapter,
    hasTextbookPhotoOrPdf: Boolean(plan.sourceMaterial && plan.sourceMaterial.includes('课本原页')),
  });
  const difficultyDirective = plan.sourceMaterial?.includes('【班型难度：')
    ? ''
    : buildClassDifficultyPrompt(
        plan.sourceMaterial?.includes('奥赛') || plan.title.includes('奥赛')
          ? 'olympiad'
          : undefined,
      );

  return [
    `请严格依据以下【Qisi AI 教师定稿教案】，为我制作一套纯教师备课课件与每页详尽的教师逐字授课稿（约 ${plan.durationMins} 分钟，以清晰的图文课件页和随堂练习页为主）：`,
    '',
    `# 课题：${plan.title}`,
    `- 学科与学段：${plan.subject} · ${plan.gradeLevel}`,
    `- 教材版本与章节：${textbookLabel}`,
    '',
    textbookGuidance,
    anchorMeta.promptBlock ? `\n${anchorMeta.promptBlock}` : '',
    difficultyDirective ? `\n${difficultyDirective}` : '',
    '',
    '## 一、核心学习目标',
    objectives,
    '',
    '## 二、子技能图谱、迷思诊断与枢纽问题',
    subskills,
    '',
    '## 三、课堂推进节拍',
    stages,
    '',
    '## 四、差异化分层脚手架',
    `- 基础巩固层：${plan.differentiation.foundation.target}｜脚手架：${plan.differentiation.foundation.scaffold}`,
    `- 标准进阶层：${plan.differentiation.standard.target}｜脚手架：${plan.differentiation.standard.scaffold}`,
    `- 拓展挑战层：${plan.differentiation.advanced.target}｜脚手架：${plan.differentiation.advanced.scaffold}`,
    '',
    '## 五、课堂启发式设问与引导策略（请充分体现在每页教师逐字授课稿中）',
    plan.socraticGuidelines,
    ...customBlocksSection,
    '',
    `请在课件封面页副标题显式注明「${textbookLabel}」，并在生成课件页、经典演示实验、随堂例题与教师逐字授课稿时严格贴合该版教材的教学边界与术语习惯，优先围绕上述“常见迷思”与自定义模块展开深入精讲与阶梯设问。`,
  ].join('\n');
}

/**
 * Exports a lesson plan into clean Markdown ready for teaching docs or Word import.
 */
export function exportLessonPlanMarkdown(plan: LessonPlanRecord): string {
  const textbookVersion = normalizeTextbookVersion(plan.textbookVersion);
  const volumeChapter = [plan.textbookVolume, plan.textbookChapter].filter(Boolean).join(' · ');
  const lines: string[] = [
    `# ${plan.title}`,
    '',
    `> **学科**：${plan.subject} ｜ **学段**：${plan.gradeLevel} ｜ **建议课时**：${plan.durationMins} 分钟 ｜ **教材版本**：${textbookVersion}${volumeChapter ? `（${volumeChapter}）` : ''}`,
    '',
    '## 一、核心学习目标',
    ...plan.learningObjectives.map((item, i) => `${i + 1}. ${item}`),
    '',
    '## 二、子技能拆解与迷思诊断',
    ...plan.subskills.flatMap((s, i) => [
      `### ${i + 1}. ${s.name}（${s.difficulty}）`,
      `- **核心概念**：${s.coreConcept}`,
      `- **典型迷思**：${s.commonMisconception}`,
      `- **枢纽追问**：${s.hingeQuestion}`,
      '',
    ]),
    '## 三、课堂推进设计',
    ...plan.lessonStages.flatMap((st, i) => [
      `### 阶段 ${i + 1}：${st.stage}（${st.duration}）`,
      `- **教师引导**：${st.teacherAction}`,
      `- **学生活动**：${st.studentActivity}`,
      `- **核心设问**：${st.keyQuestion}`,
      '',
    ]),
    '## 四、三层差异化教学脚手架',
    `- **基础巩固层**：${plan.differentiation.foundation.target} ｜ 脚手架：${plan.differentiation.foundation.scaffold} ｜ 任务：${plan.differentiation.foundation.task}`,
    `- **标准进阶层**：${plan.differentiation.standard.target} ｜ 脚手架：${plan.differentiation.standard.scaffold} ｜ 任务：${plan.differentiation.standard.task}`,
    `- **拓展挑战层**：${plan.differentiation.advanced.target} ｜ 脚手架：${plan.differentiation.advanced.scaffold} ｜ 任务：${plan.differentiation.advanced.task}`,
    '',
    '## 五、课堂启发式设问与引导策略',
    plan.socraticGuidelines,
  ];

  if (plan.customBlocks && plan.customBlocks.length > 0) {
    lines.push('', '## 六、扩展教案模块');
    plan.customBlocks.forEach((b, i) => {
      lines.push('', formatCustomBlockText(b, i));
    });
  }

  return lines.join('\n') + '\n';
}
