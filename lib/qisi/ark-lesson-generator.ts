import 'server-only';

import { jsonrepair } from 'jsonrepair';
import {
  deepRepairLatexInObject,
  escapeLatexInJsonStrings,
} from '@openmaic/generation';
import type {
  LessonDifferentiation,
  LessonPlanDraft,
  LessonPlanRecord,
  LessonStage,
  LessonSubskill,
} from './lesson-prep-types';
import {
  buildTextbookPedagogyPrompt,
  formatTextbookFullLabel,
  normalizeTextbookVersion,
} from './textbook-catalog';
import {
  buildClassDifficultyPrompt,
  buildTextbookAnchorPrompt,
  normalizeClassDifficulty,
  type ClassDifficultyId,
  type UploadedMaterialIntent,
} from './k12-production-specs';
import type { LessonCustomBlock } from './lesson-prep-types';

const ARK_CODING_ENDPOINT = 'https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions';
const ARK_MODEL = 'ark-code-latest';

export interface GenerateLessonPrepParams {
  readonly topic: string;
  readonly subject: string;
  readonly gradeLevel: string;
  readonly durationMins: number;
  readonly textbookVersion?: string;
  readonly textbookVolume?: string;
  readonly textbookChapter?: string;
  readonly classDifficulty?: ClassDifficultyId;
  readonly materialIntent?: UploadedMaterialIntent;
  readonly hasTextbookPhotoOrPdf?: boolean;
  readonly notes?: string;
  readonly sourceMaterial?: string;
}

const SYSTEM_PROMPT = `你是 Qisi AI 资深全学科教研专家，精通逆向教学设计（UbD）、布鲁姆认知目标分类（Bloom's Taxonomy）、Tomlinson 三层差异化脚手架与苏格拉底启发式教学法。

你的任务是根据教师提供的课题、学段、课时与可选教研材料，输出一份可直接用于真实课堂授课与配套课件生成的高质量结构化教案。

严格输出要求：
1. 必须仅返回合法 JSON 对象，不要包含任何额外说明。
2. 每个字段精炼控制在 1～2 句（35～80 字），语言专业、直击教学痛点，避免冗长空话。
3. 数学/物理/化学公式统一使用标准 LaTeX 行内格式（$...$），JSON 字符串内反斜杠严格双反斜杠转义。
4. JSON 结构必须严格符合以下 Schema：
{
  "title": "精准有吸引力的课题名称",
  "learningObjectives": ["可观察、可评估的学习目标1", "目标2", "目标3"],
  "subskills": [
    {
      "id": "sk-1",
      "name": "子技能名称（4~5个，由浅入深）",
      "difficulty": "基础" | "进阶" | "拓展",
      "coreConcept": "核心知识要点（简明精准）",
      "commonMisconception": "学生最常掉入的具体迷思/易错点",
      "hingeQuestion": "能瞬间暴露该迷思的课堂枢纽追问（苏格拉底式，不泄题）"
    }
  ],
  "lessonStages": [
    {
      "stage": "阶段名称（共4个阶段，总时长严格等于目标课时）",
      "duration": "例如：8 分钟",
      "teacherAction": "教师精准引导动作",
      "studentActivity": "学生可落地的思维/探究活动",
      "keyQuestion": "该环节最关键的一个启发式问题"
    }
  ],
  "differentiation": {
    "foundation": {
      "target": "基础巩固层适用学情画像",
      "scaffold": "具体可视化的脚手架工具或提示卡",
      "task": "基础层可执行任务"
    },
    "standard": {
      "target": "标准进阶层适用学情画像",
      "scaffold": "半开放支架与思维引导策略",
      "task": "标准层核心挑战任务"
    },
    "advanced": {
      "target": "拓展挑战层适用学情画像",
      "scaffold": "撤除脚手架后的开放迁移方向",
      "task": "高阶临界/跨情境迁移任务"
    }
  },
  "socraticGuidelines": "3条针对本节课迷思定制的苏格拉底辅导硬约束（明确禁止直接灌输答案，给出纠错追问路径，换行分隔）"
}`;

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

function parseRobustJson(raw: string): Record<string, unknown> {
  const candidate = extractJsonText(raw);
  const latexProtected = escapeLatexInJsonStrings(candidate);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(latexProtected) as Record<string, unknown>;
  } catch {
    try {
      parsed = JSON.parse(candidate) as Record<string, unknown>;
    } catch {
      try {
        parsed = JSON.parse(jsonrepair(latexProtected)) as Record<string, unknown>;
      } catch {
        const sanitized = latexProtected.replace(/\\(?![\\/"bfnrtu])/g, '\\\\');
        parsed = JSON.parse(jsonrepair(sanitized)) as Record<string, unknown>;
      }
    }
  }
  return deepRepairLatexInObject(parsed);
}

function normalizeDifficulty(val: unknown): '基础' | '进阶' | '拓展' {
  if (val === '基础' || val === '进阶' || val === '拓展') return val;
  return '进阶';
}

export async function generateLessonPlanWithArk(
  params: GenerateLessonPrepParams,
): Promise<LessonPlanDraft> {
  const apiKey = process.env.ARK_API_KEY;
  if (!apiKey) {
    throw new Error('服务器未配置 ARK_API_KEY，无法调用智能备课引擎。');
  }

  const textbookVersion = normalizeTextbookVersion(params.textbookVersion);
  const textbookVolume = (params.textbookVolume ?? '').trim();
  const textbookChapter = (params.textbookChapter ?? '').trim();
  const classDifficulty = normalizeClassDifficulty(params.classDifficulty);
  const textbookPrompt = buildTextbookPedagogyPrompt({
    textbookVersion,
    textbookVolume,
    textbookChapter,
    subject: params.subject,
    gradeLevel: params.gradeLevel,
  });
  const anchorMeta = buildTextbookAnchorPrompt({
    subject: params.subject,
    topic: params.topic,
    textbookChapter,
    hasTextbookPhotoOrPdf: params.hasTextbookPhotoOrPdf || params.materialIntent === 'textbook_page',
  });
  const difficultyPrompt = buildClassDifficultyPrompt(classDifficulty);
  const mustTeachDirective =
    params.materialIntent === 'must_teach_question'
      ? '【📌 教师自带原题必讲指令】下方参考资料包含教师亲选的课堂必讲原题/压轴题/奥赛题！你必须：1）在 JSON 中额外输出 "customBlocks" 数组，把每一道教师上传的原题一字不差地放进 type="exercise" 的随堂例题块中（含 question 原题、hint 思维切入与易错点拨、answer 分步规范解析、difficulty="挑战"）；2）在 lessonStages 教学环节中明确安排精讲该原题的环节与时长！'
      : '';

  const trimmedMaterial = (params.sourceMaterial ?? '').trim().slice(0, 9000);
  const userPrompt = [
    `课题/核心主题：${params.topic}`,
    `学科：${params.subject}`,
    `授课学段/年级：${params.gradeLevel}`,
    `计划课时：${params.durationMins} 分钟`,
    `指定教材：${formatTextbookFullLabel({ textbookVersion, textbookVolume, textbookChapter })}`,
    '',
    textbookPrompt,
    anchorMeta.promptBlock ? `\n${anchorMeta.promptBlock}` : '',
    '',
    difficultyPrompt,
    mustTeachDirective ? `\n${mustTeachDirective}` : '',
    '',
    params.notes?.trim() ? `教师补充要求与学情痛点：${params.notes.trim()}` : '',
    trimmedMaterial ? `教师上传的课本原页/题库/教研资料：\n${trimmedMaterial}` : '',
    '',
    '请直接返回严格符合 Schema 的中文 JSON 教案对象（包含 4 个子技能、4 个课堂阶段、3 层差异化脚手架、苏格拉底辅导守则；如教师提供了必讲原题或需要随堂例题/板书，请同时输出 customBlocks 数组）。务必严格落实指定教材版本的课本原实验、前置知识边界、符号术语与班型难度梯度。',
  ]
    .filter(Boolean)
    .join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 150_000);

  try {
    const response = await fetch(ARK_CODING_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: ARK_MODEL,
        temperature: 0.35,
        thinking: { type: 'disabled' },
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`备课模型调用失败（HTTP ${response.status}）：${errText.slice(0, 200)}`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('备课模型返回内容为空，请重试。');
    }

    const parsed = parseRobustJson(content);

    const rawObjectives = Array.isArray(parsed.learningObjectives)
      ? parsed.learningObjectives.map((x) => String(x).trim()).filter(Boolean)
      : [];

    const rawSubskills: LessonSubskill[] = Array.isArray(parsed.subskills)
      ? parsed.subskills.map((item, idx) => {
          const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            id: String(obj.id || `sk-${idx + 1}`),
            name: String(obj.name || `核心子技能 ${idx + 1}`),
            difficulty: normalizeDifficulty(obj.difficulty),
            coreConcept: String(obj.coreConcept || ''),
            commonMisconception: String(obj.commonMisconception || ''),
            hingeQuestion: String(obj.hingeQuestion || ''),
          };
        })
      : [];

    const rawStages: LessonStage[] = Array.isArray(parsed.lessonStages)
      ? parsed.lessonStages.map((item, idx) => {
          const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            stage: String(obj.stage || `教学阶段 ${idx + 1}`),
            duration: String(obj.duration || '10 分钟'),
            teacherAction: String(obj.teacherAction || ''),
            studentActivity: String(obj.studentActivity || ''),
            keyQuestion: String(obj.keyQuestion || ''),
          };
        })
      : [];

    const diffObj = (
      parsed.differentiation && typeof parsed.differentiation === 'object'
        ? parsed.differentiation
        : {}
    ) as Record<string, Record<string, unknown> | undefined>;

    const pickTier = (key: 'foundation' | 'standard' | 'advanced') => ({
      target: String(diffObj[key]?.target || ''),
      scaffold: String(diffObj[key]?.scaffold || ''),
      task: String(diffObj[key]?.task || ''),
    });

    const differentiation: LessonDifferentiation = {
      foundation: pickTier('foundation'),
      standard: pickTier('standard'),
      advanced: pickTier('advanced'),
    };

    const socraticGuidelines =
      typeof parsed.socraticGuidelines === 'string' && parsed.socraticGuidelines.trim()
        ? parsed.socraticGuidelines.trim()
        : '1. 不直接给出最终答案，针对学生常见迷思设计递进追问。\n2. 每次对话只推进一个核心概念，确认理解后再进入下一步。\n3. 遇到卡壳时先提供生活类比或半步脚手架，引导学生自主修正错误。';

    const rawCustomBlocks: LessonCustomBlock[] = Array.isArray(parsed.customBlocks)
      ? parsed.customBlocks
          .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
          .slice(0, 8)
          .map((b, idx) => ({
            id: String(b.id || `cb-${Date.now().toString(36)}-${idx + 1}`),
            type: (
              ['blackboard', 'exercise', 'checklist', 'table', 'callout', 'homework', 'richtext'].includes(
                String(b.type),
              )
                ? String(b.type)
                : 'exercise'
            ) as LessonCustomBlock['type'],
            title: String(b.title || `随堂精讲 ${idx + 1}`),
            ...(typeof b.content === 'string' ? { content: b.content } : {}),
            ...(typeof b.sideContent === 'string' ? { sideContent: b.sideContent } : {}),
            ...(typeof b.question === 'string' ? { question: b.question } : {}),
            ...(typeof b.hint === 'string' ? { hint: b.hint } : {}),
            ...(typeof b.answer === 'string' ? { answer: b.answer } : {}),
            ...(b.difficulty === '基础' || b.difficulty === '提升' || b.difficulty === '挑战'
              ? { difficulty: b.difficulty }
              : {}),
            ...(typeof b.requiredTask === 'string' ? { requiredTask: b.requiredTask } : {}),
            ...(typeof b.optionalTask === 'string' ? { optionalTask: b.optionalTask } : {}),
            ...(typeof b.extensionTask === 'string' ? { extensionTask: b.extensionTask } : {}),
          }))
      : [];

    const alignmentBadge =
      params.hasTextbookPhotoOrPdf || params.materialIntent === 'textbook_page'
        ? `✅ 已对齐课本原页 · ${formatTextbookFullLabel({ textbookVersion, textbookVolume, textbookChapter })}`
        : anchorMeta.anchor
          ? `✅ 已对齐新课标课本锚点 · ${anchorMeta.anchor.textbookTitle}`
          : '';
    const enrichedSourceMaterial = [alignmentBadge, trimmedMaterial].filter(Boolean).join('\n\n');

    return {
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim()
          : params.topic.trim(),
      subject: params.subject.trim() || '综合学科',
      gradeLevel: params.gradeLevel.trim() || '通用学段',
      durationMins: Math.max(15, Math.min(180, Number(params.durationMins) || 45)),
      textbookVersion,
      textbookVolume,
      textbookChapter,
      sourceMaterial: enrichedSourceMaterial,
      learningObjectives: rawObjectives.length > 0 ? rawObjectives : [`理解并掌握「${params.topic}」的核心概念与迁移应用。`],
      subskills: rawSubskills,
      lessonStages: rawStages,
      differentiation,
      socraticGuidelines,
      ...(rawCustomBlocks.length > 0 ? { customBlocks: rawCustomBlocks } : {}),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface AdaptTextbookParams {
  readonly textbookVersion: string;
  readonly textbookVolume?: string;
  readonly textbookChapter?: string;
  readonly notes?: string;
}

/**
 * Cross-edition lesson adaptation ("同课异构 · 一键换版本重构"):
 * Rebuilds a lesson plan to faithfully match a target textbook edition's
 * experiments, prerequisite boundary, notation, and column conventions.
 */
export async function adaptLessonPlanTextbookWithArk(
  sourcePlan: LessonPlanRecord,
  target: AdaptTextbookParams,
): Promise<LessonPlanDraft> {
  const fromLabel = formatTextbookFullLabel(sourcePlan);
  const targetVersion = normalizeTextbookVersion(target.textbookVersion);
  const targetVolume = (target.textbookVolume ?? '').trim();
  const targetChapter = (target.textbookChapter ?? '').trim();
  const toLabel = formatTextbookFullLabel({
    textbookVersion: targetVersion,
    textbookVolume: targetVolume,
    textbookChapter: targetChapter,
  });

  const adaptationContext = [
    `【同课异构 · 教材版本重构任务】`,
    `请基于以下原教案（原教材：${fromLabel}），将其完整重构适配为「${toLabel}」版本的新教案：`,
    `- 保留原课题的核心育人价值与思维深度，但全面按「${targetVersion}」重构：`,
    `  1) 替换/重写导入情境与经典实验器材，严格贴合目标教材；`,
    `  2) 核对前置知识边界，删除目标教材本册尚未学到的超纲概念，补充目标教材独有的铺垫；`,
    `  3) 统一公式符号、概念定义与栏目风格（如想想议议/迷你实验室/活动/做一做等）；`,
    `  4) 在标题中自然保留课题名（可在末尾或副标题体现新版本特色，不必冗余堆砌）。`,
    target.notes?.trim() ? `- 教师额外重构要求：${target.notes.trim()}` : '',
    '',
    `### 原教案摘要参考`,
    `- 原标题：${sourcePlan.title}`,
    `- 原学习目标：${sourcePlan.learningObjectives.join('；')}`,
    `- 原教学环节：${sourcePlan.lessonStages.map((s) => `${s.stage}(${s.duration}): ${s.teacherAction}`).join('\n  ')}`,
    `- 原核心子技能与迷思：${sourcePlan.subskills.map((s) => `${s.name}（迷思：${s.commonMisconception}）`).join('；')}`,
  ]
    .filter(Boolean)
    .join('\n');

  const adapted = await generateLessonPlanWithArk({
    topic: targetChapter || sourcePlan.title,
    subject: sourcePlan.subject,
    gradeLevel: sourcePlan.gradeLevel,
    durationMins: sourcePlan.durationMins,
    textbookVersion: targetVersion,
    textbookVolume: targetVolume,
    textbookChapter: targetChapter,
    notes: adaptationContext,
    sourceMaterial: sourcePlan.sourceMaterial,
  });

  return {
    ...adapted,
    customBlocks: sourcePlan.customBlocks ?? [],
  };
}

export type RewriteBlockSection =
  | 'learningObjectives'
  | 'subskills'
  | 'lessonStages'
  | 'differentiation'
  | 'socraticGuidelines';

export interface RewriteBlockParams {
  readonly plan: LessonPlanRecord;
  readonly section: RewriteBlockSection;
  readonly instruction: string;
}

/**
 * Rewrites a single targeted section of an existing lesson plan without touching
 * any other section. Returns a preview value so the teacher can compare and
 * explicitly click「采纳替换」or discard.
 */
export async function rewriteLessonBlockWithArk(
  params: RewriteBlockParams,
): Promise<{
  section: RewriteBlockSection;
  preview: unknown;
  summary: string;
}> {
  const apiKey = process.env.ARK_API_KEY;
  if (!apiKey) {
    throw new Error('服务器未配置 ARK_API_KEY，无法调用 AI 局部改写。');
  }

  const { plan, section, instruction } = params;
  const textbookLabel = formatTextbookFullLabel(plan);

  const schemaBySection: Record<RewriteBlockSection, string> = {
    learningObjectives:
      '{ "summary": "一句话改动说明", "value": ["重写后的学习目标1", "目标2", "目标3"] }',
    subskills:
      '{ "summary": "一句话改动说明", "value": [{ "id": "sk-1", "name": "...", "difficulty": "基础"|"进阶"|"拓展", "coreConcept": "...", "commonMisconception": "...", "hingeQuestion": "..." }] }',
    lessonStages:
      '{ "summary": "一句话改动说明", "value": [{ "stage": "...", "duration": "8 分钟", "teacherAction": "...", "studentActivity": "...", "keyQuestion": "..." }] }',
    differentiation:
      '{ "summary": "一句话改动说明", "value": { "foundation": { "target": "...", "scaffold": "...", "task": "..." }, "standard": { "target": "...", "scaffold": "...", "task": "..." }, "advanced": { "target": "...", "scaffold": "...", "task": "..." } } }',
    socraticGuidelines:
      '{ "summary": "一句话改动说明", "value": "1. ...\\n2. ...\\n3. ..." }',
  };

  const currentValue = plan[section];
  const prompt = [
    `你正在帮一线 K12 教师局部精修教案《${plan.title}》（${plan.subject} · ${plan.gradeLevel} · ${plan.durationMins} 分钟 · 教材：${textbookLabel}）。`,
    `本次仅改写模块：${section}，其他模块保持不变。`,
    `教师改写要求：${instruction.trim()}`,
    `当前原内容 JSON：\n${JSON.stringify(currentValue, null, 2)}`,
    '',
    `严格要求：`,
    `1. 紧扣指定教材「${textbookLabel}」，不得超纲或串版；公式统一用 $...$ LaTeX。`,
    `2. 仅返回合法 JSON，严格匹配如下 Schema：\n${schemaBySection[section]}`,
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  try {
    const res = await fetch(ARK_CODING_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: ARK_MODEL,
        temperature: 0.4,
        thinking: { type: 'disabled' },
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              '你是 Qisi AI K12 教研精修助手。请严格按教师指令局部改写指定教案模块，只输出合法 JSON 对象。',
          },
          { role: 'user', content: prompt },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`AI 局部改写失败（HTTP ${res.status}）`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content ?? '';
    const parsed = parseRobustJson(raw);
    if (parsed.value === undefined) {
      throw new Error('模型返回的局部改写结果缺少 value 字段，请重试。');
    }
    return {
      section,
      preview: parsed.value,
      summary: typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : '已按要求完成局部改写，请确认是否采纳。',
    };
  } finally {
    clearTimeout(timer);
  }
}
