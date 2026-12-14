import 'server-only';

import type { AgentTool } from '@earendil-works/pi-agent-core';
import { Type, type Static } from 'typebox';
import { nanoid } from 'nanoid';

import {
  createLessonPlan,
  getLessonPlanById,
  listLessonPlans,
  updateLessonPlan,
} from '@/lib/qisi/lesson-prep-db';
import {
  buildClassroomPromptFromLesson,
  type CalloutTone,
  type LessonCustomBlock,
  type LessonCustomBlockType,
  type LessonPlanDraft,
  type LessonPlanRecord,
} from '@/lib/qisi/lesson-prep-types';
import {
  adaptLessonPlanTextbookWithArk,
  generateLessonPlanWithArk,
} from '@/lib/qisi/ark-lesson-generator';
import { getTeacherProfile, rememberTeacherTextbook } from '@/lib/qisi/teacher-profile-db';
import { formatTeacherProfilePromptBlock } from '@/lib/qisi/teacher-profile-types';
import {
  doesStageAndSubjectMatch,
  formatTextbookFullLabel,
  normalizeTextbookVersion,
  UNIVERSAL_TEXTBOOK,
} from '@/lib/qisi/textbook-catalog';
import { checkRateLimit } from '@/lib/qisi/rate-limit';
import { recordTelemetryEvent } from '@/lib/qisi/telemetry';
import { deepRepairLatexInObject } from '@openmaic/generation';

export const LESSON_PLAN_TOOL_NAMES = [
  'list_lesson_plans',
  'get_lesson_plan',
  'create_lesson_plan',
  'update_lesson_plan',
  'adapt_lesson_plan_textbook',
  'save_teacher_textbook',
] as const;

export const LESSON_PLAN_TOOLS_PROMPT = `## 我的教案与 K12 教材版本规范（必须严格遵守）

### 一、K12 教材版本智能追问机制（仅在生成新教案 / 新课件时触发）
1. **何时必须先用 \`ask_user\` 追问教材版本**：
   - 当教师要求**生成新教案**或**生成新课件**，且属于 **K12 学科课程（小学/初中/高中）**，同时满足以下全部条件时，**必须在调用 \`create_lesson_plan\` 或 \`create_stage\` 之前先调用 \`ask_user\` 确认教材**：
     a) 本次输入中未指明教材版本（也不含 \`【指定教材：...】\` 标签）；
     b) 教师的「备课档案」（含全部已保存预设）里尚未配置**同时匹配本次学段（小学/初中/高中）与学科**的默认教材版本（严格双匹配：例如档案是小学一年级数学、但本次提问是高中数学时，属于未命中，必须彻底忽略小学档案，按高中数学正常用 \`ask_user\` 确认人教A版/人教B版/北师大版等；只有学段+学科双命中时才静默沿用档案）；
     c) 本次未上传教材 PDF / 讲义图片附件；
     d) 非纯通用型/非学科课程（班会课、心理课、安全教育、通用写作方法等不追问）；
     e) 本轮对话中此前尚未确认过该课题的教材版本（确认过一次后，后续改教案或转课件不再重复问）。
2. **追问卡片设计要求（一次问完，绝不连环追问）**：
   - 使用 \`ask_user\` 弹出交互选项卡片，根据学科**动态列出 4～5 个主流新版教材**（2022 新课标 / 2024 新教材）：
     - 语文 / 历史 / 道德与法治 / 思想政治：\`统编版（2024新版）\`、\`新课标通用版\`
     - 初中物理：\`人教版（2024新版）\`、\`沪科版（2024新版）\`、\`苏科版（2024新版）\`、\`北师大版（2024新版）\`、\`教科版（2024新版）\`、\`不限版本（新课标通用版）\`
     - 高中物理：\`人教版（新版）\`、\`鲁科版（新版）\`、\`粤教版（新版）\`、\`沪科版（新版）\`、\`不限版本（新课标通用版）\`
     - 初中数学：\`人教版（2024新版）\`、\`北师大版（2024新版）\`、\`苏科版（2024新版）\`、\`华师大版\`、\`浙教版\`、\`不限版本（新课标通用版）\`
     - 高中数学：\`人教A版（新版）\`、\`人教B版（新版）\`、\`北师大版（新版）\`、\`苏教版（新版）\`、\`不限版本（新课标通用版）\`
     - 小学数学：\`人教版（新版）\`、\`北师大版（新版）\`、\`苏教版（新版）\`、\`青岛版\`、\`不限版本（新课标通用版）\`
     - 英语：\`人教版（2024新版）\`、\`外研版（2024新版）\`、\`译林版（2024新版）\`、\`北师大版\`、\`不限版本（新课标通用版）\`
     - 化学：\`人教版（2024新版）\`、\`沪教版（2024新版）\`、\`鲁科版/鲁教版\`、\`科粤版/苏教版\`、\`不限版本（新课标通用版）\`
     - 生物/地理/科学：按对应主流新版教材列出 4～5 项 + \`不限版本（新课标通用版）\`。
   - 若提问同时缺少**学段/年级/册次**，必须在**同一张 \`ask_user\` 卡片**里合并问完，不要分两轮追问。
   - 当教师选定具体教材版本后，若其备课档案原本为空，调用 \`save_teacher_textbook\`（或在 \`create_lesson_plan\` 中自动保存）顺手记入档案，并在回复中轻声告知“已自动为您记入备课档案”。
3. **联网核对防幻觉**：
   - 若当前会话已启用联网搜索工具（\`web_search\`），且教师指定了具体版本与章节但你对该 2024 新版教材的具体章节编排或演示实验器材存在不确定性，可先快速检索核实一次，避免跨版本串题或编造目录。
4. **教材差异化五大落地维度（教案与课件同等适用）**：
   - ① 导入情境与经典实验严格贴合所选版本（绝不串用他版器材/案例）；
   - ② 知识边界与不超纲（严格按该版该册前置知识展开，不提前引入未学公式）；
   - ③ 公式符号、概念表述与术语习惯对齐教材原文；
   - ④ 板书与随堂例题风格呼应教材栏目（如人教版想想议议/科学世界、沪科版迷你实验室、苏科版活动/STS、北师大版做一做/议一议等）；
   - ⑤ **显式标注**：教案元数据及课件封面页副标题必须明确注明「教材版本 · 册次/章节」（未选具体版本时统一标注「${UNIVERSAL_TEXTBOOK}」）。

### 二、「我的教案」原生结构化工具规范
1. **教师要求写教案 / 生成教案 / 教学设计时**：
   - 禁止只输出普通聊天文字，也禁止误用 \`create_stage\` 直接建 PPT 课件（除非同时要求做课件）。
   - 必须调用 \`create_lesson_plan\`（务必传入已确认的 \`textbookVersion\`、\`textbookVolume\`、\`textbookChapter\`）生成标准结构化教案并自动存入「我的教案」。
2. **教师要求修改 / 补充已有教案时**：
   - 调用 \`update_lesson_plan\` 直接更新同一份教案；追加教学组件优先使用 \`addCustomBlocks\`。
3. **教师要求“换教材版本重构 / 同课异构”时**（例如“把这份人教版教案改成沪科版”）：
   - 调用 \`adapt_lesson_plan_textbook\` 自动基于原教案派生目标教材版本的新教案并存入「我的教案」。
4. **教师要求依据教案制作课件时**：
   - 先调用 \`get_lesson_plan\` 读取完整教案，按其中的教材版本、目标、迷思与教学环节制作课件（封面副标题注明教材版本与册次），完成后调用 \`update_lesson_plan\` 回写 \`linkedStageId\`。
5. **简洁回复**：调用 \`create_lesson_plan\` / \`update_lesson_plan\` / \`adapt_lesson_plan_textbook\` 成功后，对话中已自动渲染可交互教案卡片，回复时只需简明概括核心亮点、教材适配说明与下一步建议，不要把整份教案原样再复述一遍。

### 三、精品 PPT 课件生成流程（v3.0 获奖公开课语义编译器 + 大纲先确认 + 3 路并发提速）
1. **互动大纲先确认（避免盲目生成返工）**：
   - 当教师要求新建一套全新 PPT 课件（且本轮尚未确认过逐页大纲）时，在确认好教材版本后，先给出一份简洁的 **7–9 页逐页大纲清单**（每页 1 行：\`第 N 页 · 标题（推荐版式：如 情境导入页 / 黑板分步板书页 / 错解门诊页 / 典例分步揭示页）\`），并轻声提示“如有课本原页/自带难题截图可直接拍照上传，我将 100% 按原题还原”，随即通过 \`ask_user\` 让教师一键拍板：
     - 选项示例：\`按此大纲直接生成课件（推荐）\` / \`增加 1 页随堂压轴例题\` / \`精简为 6 页紧凑版\` / \`我想先调整某几页\`。
   - 若教师是从「我的教案」点击“一键生成备课课件”或已自带明确逐页目录，则直接开干不额外打扰。
2. **3 路并发提速（优先调用 \`generate_scenes_batch\`）**：
   - 大纲确认并创建 stage 后，**必须优先调用 \`generate_scenes_batch\`** 批量并发生成页面（每批传 3–6 页，底层自动 3 路并发，速度提升 3 倍！），不要再傻等一页一页串行调用 \`generate_scene\`。
3. **v3.0 获奖公开课 11 套语义模板轮换（严禁连续两页撞版、彻底告别枯燥方框）**：
   - 底层已升级为「学科网/希沃获奖公开课语义编译器」，每页 \`design\` 必须显式指定最匹配的模板名（**严禁连续两页重复同一模板**）：
     - \`hero_cover\`（封面页，配精美情境大图与3个学习航标）
     - \`scenario_hook\`（左大情境插画 + 右观察发现与核心探究问题 + 点击提示）
     - \`step_blackboard\`（仿真教室黑板逐行板书推导，第2–4步自动点击分步揭示 + 侧边彩色批注）
     - \`concept_deconstruct\`（核心定义条 + 三维度卡片拆解 + 一句话记忆口诀）
     - \`misconception_clinic\`（红绿对比错解门诊：左典型错解与错因诊断 vs 右点击揭示规范正解 + 避坑口诀）
     - \`worked_example_reveal\`（左课本原题与配图 + 右三阶点击揭示：思路切入 → 规范解答 → 检验变式）
     - \`diagram_deep_dive\`（左高清确定性矢量教具/地图 + 右三步图解剖析）
     - \`experiment_inquiry\`（猜想 → 控制变量与器材 → 三步实验流程 → 点击揭示实验结论）
     - \`poetry_reading\`（语文/文史专属：左意境插画与作者档案 + 右宣纸经典原文与点击揭示赏析）
     - \`comparison_matrix\`（多维度横向对比法则表 + 对比发现总结）
     - \`summary_mindmap\`（知识网络梳理 + 本课记忆口诀 + 基础/拓展分层作业）
   - **高年级理科图与地图必须用内置确定性 SVG 教具**：在 \`design\` 中指明 \`widget:unit_circle\` / \`widget:formula_flowchart\` / \`widget:coord_plane\` / \`widget:physics_force\` / \`widget:circuit_diagram\` / \`widget:geometry_figure\` / \`widget:number_line\` / \`widget:math_bar_model\` / \`widget:china_map\`（唯一合规中国地图，含台湾与南海九段线）/ \`widget:world_map\`，严禁手绘复杂几何线框或中国地图！
   - **数学/理化公式防损坏铁律（全局生效）**：在任何工具参数（教案、课件大纲、\`patch_stage\`）中书写 LaTeX 公式时，**JSON 字符串内必须双写反斜杠**（如 \`\\\\frac{2t}{1+t^2}\`、\`\\\\theta\`、\`\\\\tan\`、\`\\\\times\`、\`\\\\beta\`、\`\\\\right\`、\`\\\\neq\`），绝不可单写 \`\\f\`/\`\\t\`/\`\\b\`/\`\\r\`/\`\\n\` 导致解析出 \`rac{...}\` 乱码；课件独立重点公式使用 \`type: "latex"\` 元素，正文行内公式用 \`<span data-inline-math="...">\` 或 \`$...$\`。`;

const VALID_BLOCK_TYPES = new Set<LessonCustomBlockType>([
  'blackboard',
  'exercise',
  'checklist',
  'table',
  'callout',
  'homework',
  'richtext',
]);

const VALID_CALLOUT_TONES = new Set<CalloutTone>([
  'keypoint',
  'difficulty',
  'warning',
  'reflection',
]);

const CustomBlockInputSchema = Type.Object({
  id: Type.Optional(Type.String({ description: 'Optional block id; auto-generated if omitted.' })),
  type: Type.Union(
    [
      Type.Literal('blackboard'),
      Type.Literal('exercise'),
      Type.Literal('checklist'),
      Type.Literal('table'),
      Type.Literal('callout'),
      Type.Literal('homework'),
      Type.Literal('richtext'),
    ],
    {
      description:
        'Widget type: blackboard (板书设计框), exercise (随堂例题卡), checklist (教具准备清单), table (对比/量规表格), callout (重难点提示框), homework (分层课后作业), richtext (自由文本模块).',
    },
  ),
  title: Type.String({ description: 'Short Chinese heading for this teaching widget.' }),
  content: Type.Optional(
    Type.String({ description: 'Main text for blackboard (主板书区), callout, or richtext.' }),
  ),
  sideContent: Type.Optional(
    Type.String({ description: 'Secondary text for blackboard (副板书/例题演算区).' }),
  ),
  tone: Type.Optional(
    Type.Union([
      Type.Literal('keypoint'),
      Type.Literal('difficulty'),
      Type.Literal('warning'),
      Type.Literal('reflection'),
    ]),
  ),
  items: Type.Optional(
    Type.Array(
      Type.Object({
        id: Type.Optional(Type.String()),
        text: Type.String(),
        checked: Type.Optional(Type.Boolean()),
      }),
    ),
  ),
  columns: Type.Optional(Type.Array(Type.String())),
  rows: Type.Optional(Type.Array(Type.Array(Type.String()))),
  question: Type.Optional(Type.String({ description: 'Exercise question text.' })),
  answer: Type.Optional(Type.String({ description: 'Exercise reference answer/solution.' })),
  hint: Type.Optional(Type.String({ description: 'Exercise scaffolding hint.' })),
  difficulty: Type.Optional(
    Type.Union([Type.Literal('基础'), Type.Literal('提升'), Type.Literal('挑战')]),
  ),
  requiredTask: Type.Optional(Type.String({ description: 'Homework required tier (必做基础).' })),
  optionalTask: Type.Optional(Type.String({ description: 'Homework optional tier (选做提升).' })),
  extensionTask: Type.Optional(Type.String({ description: 'Homework extension tier (拓展探究).' })),
});

const SubskillSchema = Type.Object({
  id: Type.Optional(Type.String()),
  name: Type.String(),
  difficulty: Type.Union([Type.Literal('基础'), Type.Literal('进阶'), Type.Literal('拓展')]),
  coreConcept: Type.String(),
  commonMisconception: Type.String(),
  hingeQuestion: Type.String(),
});

const LessonStageSchema = Type.Object({
  stage: Type.String(),
  duration: Type.String(),
  teacherAction: Type.String(),
  studentActivity: Type.String(),
  keyQuestion: Type.String(),
});

const DifferentiationTierSchema = Type.Object({
  target: Type.String(),
  scaffold: Type.String(),
  task: Type.String(),
});

const DifferentiationSchema = Type.Object({
  foundation: DifferentiationTierSchema,
  standard: DifferentiationTierSchema,
  advanced: DifferentiationTierSchema,
});

const ListLessonPlansParams = Type.Object({
  query: Type.Optional(
    Type.String({ description: 'Optional keyword to filter by title, subject, textbook, or grade.' }),
  ),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
});

const GetLessonPlanParams = Type.Object({
  planId: Type.String({ description: 'The lesson plan id (e.g. lp_xxxxxxxxxx).' }),
});

const CreateLessonPlanParams = Type.Object({
  topic: Type.String({ description: 'Core lesson topic or knowledge point to teach.' }),
  subject: Type.Optional(
    Type.String({ description: 'Subject name (e.g. 初中物理, 高中数学). Defaults to teacher profile.' }),
  ),
  gradeLevel: Type.Optional(
    Type.String({ description: 'Grade level (e.g. 初二, 高一). Defaults to teacher profile.' }),
  ),
  durationMins: Type.Optional(
    Type.Integer({ minimum: 10, maximum: 180, description: 'Class duration in minutes (default 45).' }),
  ),
  textbookVersion: Type.Optional(
    Type.String({
      description:
        'Textbook edition (e.g. 人教版（2024新版）, 沪科版（2024新版）, 统编版（2024新版）, or 新课标通用版).',
    }),
  ),
  textbookVolume: Type.Optional(
    Type.String({ description: 'Textbook volume/book (e.g. 八年级下册, 必修第一册).' }),
  ),
  textbookChapter: Type.Optional(
    Type.String({ description: 'Textbook unit/chapter (e.g. 第九章 第1节 压强).' }),
  ),
  notes: Type.Optional(
    Type.String({ description: 'Teacher requirements, student difficulties, or textbook constraints.' }),
  ),
  sourceMaterial: Type.Optional(
    Type.String({ description: 'Optional reference material or textbook excerpt.' }),
  ),
  customBlocks: Type.Optional(
    Type.Array(CustomBlockInputSchema, {
      description: 'Optional extra teaching widgets (blackboard, exercise, homework, etc.) to attach.',
    }),
  ),
});

const UpdateLessonPlanParams = Type.Object({
  planId: Type.String({ description: 'The lesson plan id to update.' }),
  title: Type.Optional(Type.String()),
  subject: Type.Optional(Type.String()),
  gradeLevel: Type.Optional(Type.String()),
  durationMins: Type.Optional(Type.Integer({ minimum: 10, maximum: 180 })),
  textbookVersion: Type.Optional(Type.String()),
  textbookVolume: Type.Optional(Type.String()),
  textbookChapter: Type.Optional(Type.String()),
  sourceMaterial: Type.Optional(Type.String()),
  learningObjectives: Type.Optional(Type.Array(Type.String())),
  subskills: Type.Optional(Type.Array(SubskillSchema)),
  lessonStages: Type.Optional(Type.Array(LessonStageSchema)),
  differentiation: Type.Optional(DifferentiationSchema),
  socraticGuidelines: Type.Optional(Type.String()),
  addCustomBlocks: Type.Optional(
    Type.Array(CustomBlockInputSchema, {
      description: 'Append new teaching widgets without overwriting existing custom blocks.',
    }),
  ),
  replaceCustomBlocks: Type.Optional(
    Type.Array(CustomBlockInputSchema, {
      description: 'Replace the full customBlocks array (use when editing or reordering existing blocks).',
    }),
  ),
  removeCustomBlockIds: Type.Optional(
    Type.Array(Type.String(), { description: 'Remove custom blocks matching these block IDs.' }),
  ),
  linkedStageId: Type.Optional(
    Type.String({ description: 'Link a generated courseware stage ID to this lesson plan.' }),
  ),
});

const AdaptLessonPlanTextbookParams = Type.Object({
  planId: Type.String({ description: 'Source lesson plan ID to adapt.' }),
  textbookVersion: Type.String({
    description: 'Target textbook version (e.g. 沪科版（2024新版）, 苏科版（2024新版）, 北师大版).',
  }),
  textbookVolume: Type.Optional(Type.String({ description: 'Target textbook volume (e.g. 八年级全一册).' })),
  textbookChapter: Type.Optional(Type.String({ description: 'Target textbook chapter.' })),
  notes: Type.Optional(Type.String({ description: 'Additional adaptation instructions.' })),
});

const SaveTeacherTextbookParams = Type.Object({
  textbookVersion: Type.String({ description: 'Confirmed textbook edition to remember in profile.' }),
  textbookVolume: Type.Optional(Type.String({ description: 'Optional volume (e.g. 八年级下册).' })),
  subject: Type.Optional(Type.String({ description: 'Subject name.' })),
  gradeLevel: Type.Optional(Type.String({ description: 'Grade level.' })),
});

function normalizeCustomBlocks(
  rawList: ReadonlyArray<Static<typeof CustomBlockInputSchema>> | undefined,
): LessonCustomBlock[] {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const out: LessonCustomBlock[] = [];
  for (const raw of rawList) {
    if (!raw || !VALID_BLOCK_TYPES.has(raw.type)) continue;
    const id = raw.id?.trim() || `blk_${nanoid(6)}`;
    const title = raw.title.trim() || '自定义模块';
    const base: LessonCustomBlock = {
      id,
      type: raw.type,
      title,
      ...(typeof raw.content === 'string' ? { content: raw.content } : {}),
      ...(typeof raw.sideContent === 'string' ? { sideContent: raw.sideContent } : {}),
      ...(raw.tone && VALID_CALLOUT_TONES.has(raw.tone) ? { tone: raw.tone } : {}),
      ...(Array.isArray(raw.items)
        ? {
            items: raw.items
              .filter(
                (it: { id?: string; text: string; checked?: boolean }) =>
                  typeof it.text === 'string' && it.text.trim(),
              )
              .map((it: { id?: string; text: string; checked?: boolean }) => ({
                id: it.id?.trim() || `chk_${nanoid(5)}`,
                text: it.text.trim(),
                checked: Boolean(it.checked),
              })),
          }
        : {}),
      ...(Array.isArray(raw.columns)
        ? { columns: raw.columns.map((c: string) => String(c)) }
        : {}),
      ...(Array.isArray(raw.rows)
        ? {
            rows: raw.rows.map((r: string[]) =>
              Array.isArray(r) ? r.map((c: string) => String(c)) : [],
            ),
          }
        : {}),
      ...(typeof raw.question === 'string' ? { question: raw.question } : {}),
      ...(typeof raw.answer === 'string' ? { answer: raw.answer } : {}),
      ...(typeof raw.hint === 'string' ? { hint: raw.hint } : {}),
      ...(raw.difficulty ? { difficulty: raw.difficulty } : {}),
      ...(typeof raw.requiredTask === 'string' ? { requiredTask: raw.requiredTask } : {}),
      ...(typeof raw.optionalTask === 'string' ? { optionalTask: raw.optionalTask } : {}),
      ...(typeof raw.extensionTask === 'string' ? { extensionTask: raw.extensionTask } : {}),
    };
    out.push(base);
  }
  return out;
}

export interface LessonPlanCardSummary {
  readonly id: string;
  readonly title: string;
  readonly subject: string;
  readonly gradeLevel: string;
  readonly durationMins: number;
  readonly textbookVersion: string;
  readonly textbookVolume?: string;
  readonly textbookChapter?: string;
  readonly objectivesCount: number;
  readonly subskillsCount: number;
  readonly stagesCount: number;
  readonly customBlocksCount: number;
  readonly objectivesPreview: readonly string[];
  readonly stageNames: readonly string[];
  readonly customBlockTitles: readonly string[];
  readonly isTemplate: boolean;
  readonly forked: boolean;
  readonly adaptedFromTitle?: string;
  readonly rememberedToProfile?: boolean;
  readonly linkedStageId?: string;
}

function summarizePlanForCard(
  plan: LessonPlanRecord,
  opts?: { forked?: boolean; adaptedFromTitle?: string; rememberedToProfile?: boolean },
): LessonPlanCardSummary {
  return {
    id: plan.id,
    title: plan.title,
    subject: plan.subject,
    gradeLevel: plan.gradeLevel,
    durationMins: plan.durationMins,
    textbookVersion: normalizeTextbookVersion(plan.textbookVersion),
    ...(plan.textbookVolume ? { textbookVolume: plan.textbookVolume } : {}),
    ...(plan.textbookChapter ? { textbookChapter: plan.textbookChapter } : {}),
    objectivesCount: plan.learningObjectives.length,
    subskillsCount: plan.subskills.length,
    stagesCount: plan.lessonStages.length,
    customBlocksCount: plan.customBlocks.length,
    objectivesPreview: plan.learningObjectives.slice(0, 2),
    stageNames: plan.lessonStages.map((s) => (s.duration ? `${s.stage}（${s.duration}）` : s.stage)),
    customBlockTitles: plan.customBlocks.map((b) => b.title),
    isTemplate: Boolean(plan.isTemplate),
    forked: Boolean(opts?.forked),
    ...(opts?.adaptedFromTitle ? { adaptedFromTitle: opts.adaptedFromTitle } : {}),
    ...(opts?.rememberedToProfile ? { rememberedToProfile: true } : {}),
    ...(plan.linkedStageId ? { linkedStageId: plan.linkedStageId } : {}),
  };
}

function toolResult(text: string, details: Record<string, unknown>, isError = false) {
  return {
    content: [{ type: 'text' as const, text }],
    details,
    ...(isError ? { isError: true } : {}),
  };
}

export function buildLessonPlanTools(ownerId: string, sessionId: string): AgentTool[] {
  const listTool: AgentTool<typeof ListLessonPlansParams, unknown> = {
    name: 'list_lesson_plans',
    label: 'List lesson plans',
    description:
      'List structured lesson plans saved in the teacher\'s "我的教案" library (including textbook edition and built-in templates).',
    parameters: ListLessonPlansParams,
    async execute(_id, params: Static<typeof ListLessonPlansParams>, signal) {
      if (signal?.aborted) throw new Error('aborted');
      const all = await listLessonPlans(ownerId);
      const q = params.query?.trim().toLowerCase() ?? '';
      const filtered = q
        ? all.filter((p) =>
            `${p.title} ${p.subject} ${p.gradeLevel} ${p.textbookVersion ?? ''} ${p.textbookVolume ?? ''} ${p.textbookChapter ?? ''} ${p.sourceMaterial}`
              .toLowerCase()
              .includes(q),
          )
        : all;
      const limit = Math.min(Math.max(params.limit ?? 20, 1), 50);
      const sliced = filtered.slice(0, limit);
      const items = sliced.map((p) => ({
        id: p.id,
        title: p.title,
        subject: p.subject,
        gradeLevel: p.gradeLevel,
        durationMins: p.durationMins,
        textbookVersion: normalizeTextbookVersion(p.textbookVersion),
        textbookVolume: p.textbookVolume || undefined,
        textbookChapter: p.textbookChapter || undefined,
        isTemplate: Boolean(p.isTemplate),
        subskillsCount: p.subskills.length,
        stagesCount: p.lessonStages.length,
        customBlocksCount: p.customBlocks.length,
        linkedSessionId: p.linkedSessionId || undefined,
        linkedStageId: p.linkedStageId || undefined,
      }));
      if (items.length === 0) {
        return toolResult('「我的教案」中暂无匹配的教案。', { count: 0, plans: [] });
      }
      const lines = items.map(
        (p) =>
          `- [${p.id}] 《${p.title}》（${p.subject} · ${p.gradeLevel} · ${p.textbookVersion}${p.textbookVolume ? `/${p.textbookVolume}` : ''} · ${p.durationMins}分钟 · ${p.subskillsCount}个子技能${p.isTemplate ? ' · 系统模板' : ''}）`,
      );
      return toolResult(`「我的教案」列表（共 ${items.length} 份）：\n${lines.join('\n')}`, {
        count: items.length,
        plans: items,
      });
    },
  };

  const getTool: AgentTool<typeof GetLessonPlanParams, unknown> = {
    name: 'get_lesson_plan',
    label: 'Read lesson plan',
    description:
      'Read the full structured details (textbook edition/volume/chapter, objectives, subskills, misconceptions, stages, differentiation, custom widgets) of a lesson plan from "我的教案" by planId.',
    parameters: GetLessonPlanParams,
    async execute(_id, params: Static<typeof GetLessonPlanParams>, signal) {
      if (signal?.aborted) throw new Error('aborted');
      const plan = await getLessonPlanById(params.planId.trim(), ownerId);
      if (!plan) {
        return toolResult(
          `未找到 ID 为 ${params.planId} 的教案，或当前账号无权查看该教案。`,
          { planId: params.planId, notFound: true },
          true,
        );
      }
      const blockIndex =
        plan.customBlocks.length > 0
          ? `\n\n### 当前自定义组件 ID 列表\n${plan.customBlocks
              .map((b) => `- [${b.id}] (${b.type}) ${b.title}`)
              .join('\n')}`
          : '\n\n### 当前自定义组件\n暂无扩展教学组件（可通过 update_lesson_plan 的 addCustomBlocks 补充板书/例题/作业等）。';
      const summary = summarizePlanForCard(plan);
      return toolResult(
        `教案 ID：${plan.id}${plan.isTemplate ? '（系统示例模板，修改时将自动派生专属副本）' : ''}\n教材版本：${formatTextbookFullLabel(plan)}\n\n${buildClassroomPromptFromLesson(plan)}${blockIndex}`,
        {
          action: 'read',
          planId: plan.id,
          title: plan.title,
          lessonPlan: summary,
        },
      );
    },
  };

  const createTool: AgentTool<typeof CreateLessonPlanParams, unknown> = {
    name: 'create_lesson_plan',
    label: 'Create structured lesson plan',
    description:
      'Generate a formal structured lesson plan aligned to the confirmed textbook edition/volume/chapter using the unified Qisi AI lesson-prep engine and persist it directly into "我的教案".',
    parameters: CreateLessonPlanParams,
    async execute(_id, params: Static<typeof CreateLessonPlanParams>, signal) {
      if (signal?.aborted) throw new Error('aborted');
      const topic = params.topic.trim();
      if (!topic) {
        return toolResult('缺少课题名称（topic），无法生成教案。', { invalid: true }, true);
      }

      const rl = checkRateLimit(`lesson-gen:${ownerId}:agent`, 20, 60 * 60 * 1000);
      if (!rl.allowed) {
        return toolResult(
          `教案生成请求过于频繁，请约 ${Math.ceil(rl.retryAfterSeconds / 60)} 分钟后再试。`,
          { rateLimited: true },
          true,
        );
      }

      const profile = await getTeacherProfile(ownerId);
      const subject = params.subject?.trim() || profile.subject || '通用学科';
      const gradeLevel = params.gradeLevel?.trim() || profile.gradeLevel || '高中';
      const durationMins =
        params.durationMins && Number.isFinite(params.durationMins) ? params.durationMins : 45;

      // Strict stage + subject match guard: NEVER let an Elementary Grade 1 profile bleed
      // its textbookVersion/textbookVolume/classProfile into a High School or Middle School lesson!
      const activeProfileMatches = doesStageAndSubjectMatch({
        requestedSubject: subject,
        requestedGrade: gradeLevel,
        profileSubject: profile.subject,
        profileGrade: profile.gradeLevel,
      });
      const matchedPreset = activeProfileMatches
        ? null
        : (profile.presets ?? []).find((p) =>
            doesStageAndSubjectMatch({
              requestedSubject: subject,
              requestedGrade: gradeLevel,
              profileSubject: p.subject,
              profileGrade: p.gradeLevel,
            }),
          ) ?? null;

      const fallbackVersion = activeProfileMatches
        ? profile.textbookVersion
        : matchedPreset?.textbookVersion || '';
      const fallbackVolume = activeProfileMatches
        ? profile.textbookVolume
        : matchedPreset?.textbookVolume || '';

      const explicitVersion = params.textbookVersion?.trim() || '';
      const textbookVersion = normalizeTextbookVersion(explicitVersion || fallbackVersion);
      const textbookVolume =
        params.textbookVolume?.trim() || (!explicitVersion ? fallbackVolume?.trim() || '' : '');
      const textbookChapter = params.textbookChapter?.trim() || '';

      const profileBlock = activeProfileMatches ? formatTeacherProfilePromptBlock(profile) : '';
      const mergedNotes = [params.notes?.trim(), profileBlock].filter(Boolean).join('\n\n');

      const generated = await generateLessonPlanWithArk({
        topic,
        subject,
        gradeLevel,
        durationMins,
        textbookVersion,
        textbookVolume,
        textbookChapter,
        notes: mergedNotes,
        sourceMaterial: params.sourceMaterial?.trim() || '',
      });
      if (signal?.aborted) throw new Error('aborted');

      const customBlocks = normalizeCustomBlocks(params.customBlocks);
      const draft: LessonPlanDraft = {
        ...generated,
        customBlocks,
        linkedSessionId: sessionId,
      };
      const created = await createLessonPlan(draft, ownerId);

      // Q10: Auto-remember confirmed textbook into Teacher Profile if their profile had no textbook yet
      let rememberedToProfile = false;
      if (explicitVersion && explicitVersion !== UNIVERSAL_TEXTBOOK && !profile.textbookVersion.trim()) {
        const mem = await rememberTeacherTextbook(ownerId, {
          subject: created.subject,
          gradeLevel: created.gradeLevel,
          textbookVersion: explicitVersion,
          textbookVolume,
        }).catch(() => ({ saved: false }));
        rememberedToProfile = mem.saved;
      }

      void recordTelemetryEvent(ownerId, 'lesson_created_ai_chat', {
        planId: created.id,
        sessionId,
        subject: created.subject,
        gradeLevel: created.gradeLevel,
        textbookVersion: created.textbookVersion,
      });

      const card = summarizePlanForCard(created, { rememberedToProfile });
      const text = [
        `已生成结构化教案并自动保存至「我的教案」：`,
        `- 教案 ID：${created.id}`,
        `- 课题：《${created.title}》`,
        `- 教材版本：${formatTextbookFullLabel(created)}`,
        `- 学科/学段/课时：${created.subject} · ${created.gradeLevel} · ${created.durationMins} 分钟`,
        `- 核心学习目标（${created.learningObjectives.length} 条）：${created.learningObjectives.join('；')}`,
        `- 子技能与迷思诊断（${created.subskills.length} 项）：${created.subskills.map((s) => s.name).join('、')}`,
        `- 教学环节（${created.lessonStages.length} 步）：${created.lessonStages.map((s) => `${s.stage}(${s.duration})`).join(' → ')}`,
        created.customBlocks.length > 0
          ? `- 已附带教学组件（${created.customBlocks.length} 个）：${created.customBlocks.map((b) => b.title).join('、')}`
          : '',
        rememberedToProfile ? `- 档案记忆：已自动将「${explicitVersion}」记入教师备课档案。` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return toolResult(text, {
        action: 'created',
        planId: created.id,
        title: created.title,
        textbookVersion: created.textbookVersion,
        lessonPlan: card,
      });
    },
  };

  const updateTool: AgentTool<typeof UpdateLessonPlanParams, unknown> = {
    name: 'update_lesson_plan',
    label: 'Update lesson plan',
    description:
      'Update an existing lesson plan in "我的教案" (modify title/textbook/objectives/subskills/stages/differentiation/guidelines, append or edit teaching widgets, or link a generated courseware stageId).',
    parameters: UpdateLessonPlanParams,
    async execute(_id, rawParams: Static<typeof UpdateLessonPlanParams>, signal) {
      if (signal?.aborted) throw new Error('aborted');
      const params = deepRepairLatexInObject(rawParams);
      const planId = params.planId.trim();
      const existing = await getLessonPlanById(planId, ownerId);
      if (!existing) {
        return toolResult(
          `未找到 ID 为 ${planId} 的教案，或当前账号无权修改该教案。`,
          { planId, notFound: true },
          true,
        );
      }

      let nextCustomBlocks: LessonCustomBlock[] | undefined;
      if (
        params.replaceCustomBlocks !== undefined ||
        params.addCustomBlocks !== undefined ||
        params.removeCustomBlockIds !== undefined
      ) {
        let base =
          params.replaceCustomBlocks !== undefined
            ? normalizeCustomBlocks(params.replaceCustomBlocks)
            : [...existing.customBlocks];
        if (params.removeCustomBlockIds && params.removeCustomBlockIds.length > 0) {
          const removeSet = new Set(params.removeCustomBlockIds);
          base = base.filter((b) => !removeSet.has(b.id));
        }
        if (params.addCustomBlocks && params.addCustomBlocks.length > 0) {
          base = [...base, ...normalizeCustomBlocks(params.addCustomBlocks)];
        }
        nextCustomBlocks = base;
      }

      const patch: Partial<LessonPlanDraft> = {
        ...(params.title !== undefined ? { title: params.title.trim() } : {}),
        ...(params.subject !== undefined ? { subject: params.subject.trim() } : {}),
        ...(params.gradeLevel !== undefined ? { gradeLevel: params.gradeLevel.trim() } : {}),
        ...(params.durationMins !== undefined ? { durationMins: params.durationMins } : {}),
        ...(params.textbookVersion !== undefined
          ? { textbookVersion: normalizeTextbookVersion(params.textbookVersion) }
          : {}),
        ...(params.textbookVolume !== undefined
          ? { textbookVolume: params.textbookVolume.trim() }
          : {}),
        ...(params.textbookChapter !== undefined
          ? { textbookChapter: params.textbookChapter.trim() }
          : {}),
        ...(params.sourceMaterial !== undefined ? { sourceMaterial: params.sourceMaterial } : {}),
        ...(params.learningObjectives !== undefined
          ? { learningObjectives: params.learningObjectives }
          : {}),
        ...(params.subskills !== undefined
          ? {
              subskills: params.subskills.map((s, idx) => ({
                id: s.id?.trim() || `sk-${idx + 1}`,
                name: s.name,
                difficulty: s.difficulty,
                coreConcept: s.coreConcept,
                commonMisconception: s.commonMisconception,
                hingeQuestion: s.hingeQuestion,
              })),
            }
          : {}),
        ...(params.lessonStages !== undefined ? { lessonStages: params.lessonStages } : {}),
        ...(params.differentiation !== undefined
          ? { differentiation: params.differentiation }
          : {}),
        ...(params.socraticGuidelines !== undefined
          ? { socraticGuidelines: params.socraticGuidelines }
          : {}),
        ...(nextCustomBlocks !== undefined ? { customBlocks: nextCustomBlocks } : {}),
        ...(params.linkedStageId !== undefined ? { linkedStageId: params.linkedStageId } : {}),
        linkedSessionId: existing.linkedSessionId || sessionId,
      };

      const res = await updateLessonPlan(planId, patch, ownerId);
      if (res === 'not_found' || res === 'forbidden') {
        return toolResult(
          res === 'forbidden' ? '无权修改其他教师的个人教案。' : '未找到对应教案。',
          { planId, error: res },
          true,
        );
      }

      void recordTelemetryEvent(ownerId, 'lesson_updated_ai_chat', {
        planId: res.plan.id,
        forked: res.forked,
        sessionId,
      });

      const card = summarizePlanForCard(res.plan, { forked: res.forked });
      const text = [
        res.forked
          ? `原教案为系统模板，已自动为您派生专属副本并保存修改：`
          : `已同步更新「我的教案」中的教案：`,
        `- 教案 ID：${res.plan.id}`,
        `- 课题：《${res.plan.title}》`,
        `- 教材版本：${formatTextbookFullLabel(res.plan)}`,
        `- 教学环节：${res.plan.lessonStages.length} 个 · 子技能：${res.plan.subskills.length} 个 · 扩展教学组件：${res.plan.customBlocks.length} 个`,
        res.plan.linkedStageId ? `- 已双向关联课件：${res.plan.linkedStageId}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return toolResult(text, {
        action: 'updated',
        planId: res.plan.id,
        title: res.plan.title,
        forked: res.forked,
        lessonPlan: card,
      });
    },
  };

  const adaptTool: AgentTool<typeof AdaptLessonPlanTextbookParams, unknown> = {
    name: 'adapt_lesson_plan_textbook',
    label: 'Adapt lesson plan to another textbook edition',
    description:
      'Cross-edition lesson adaptation (同课异构): reconstruct an existing lesson plan for a different textbook edition (adapting demo experiments, prerequisite boundary, notation, and column style) and save as a new lesson plan in "我的教案".',
    parameters: AdaptLessonPlanTextbookParams,
    async execute(_id, params: Static<typeof AdaptLessonPlanTextbookParams>, signal) {
      if (signal?.aborted) throw new Error('aborted');
      const source = await getLessonPlanById(params.planId.trim(), ownerId);
      if (!source) {
        return toolResult(
          `未找到 ID 为 ${params.planId} 的原教案，无法执行同课异构重构。`,
          { planId: params.planId, notFound: true },
          true,
        );
      }

      const rl = checkRateLimit(`lesson-gen:${ownerId}:agent`, 20, 60 * 60 * 1000);
      if (!rl.allowed) {
        return toolResult(
          `重构请求过于频繁，请约 ${Math.ceil(rl.retryAfterSeconds / 60)} 分钟后再试。`,
          { rateLimited: true },
          true,
        );
      }

      const targetVersion = normalizeTextbookVersion(params.textbookVersion);
      const adaptedDraft = await adaptLessonPlanTextbookWithArk(source, {
        textbookVersion: targetVersion,
        textbookVolume: params.textbookVolume,
        textbookChapter: params.textbookChapter,
        notes: params.notes,
      });
      if (signal?.aborted) throw new Error('aborted');

      const created = await createLessonPlan(
        {
          ...adaptedDraft,
          linkedSessionId: sessionId,
        },
        ownerId,
      );

      void recordTelemetryEvent(ownerId, 'lesson_adapted_textbook_chat', {
        sourcePlanId: source.id,
        newPlanId: created.id,
        fromVersion: source.textbookVersion,
        toVersion: targetVersion,
      });

      const card = summarizePlanForCard(created, { adaptedFromTitle: source.title });
      return toolResult(
        `已完成「同课异构」教材版本重构并保存为新教案：\n- 新教案 ID：${created.id}\n- 课题：《${created.title}》\n- 原版本：${formatTextbookFullLabel(source)} → 新版本：${formatTextbookFullLabel(created)}\n- 已按目标教材重写导入情境/实验、前置知识边界与术语习惯，原教案保留未动。`,
        {
          action: 'created',
          adapted: true,
          planId: created.id,
          title: created.title,
          textbookVersion: created.textbookVersion,
          lessonPlan: card,
        },
      );
    },
  };

  const saveTextbookTool: AgentTool<typeof SaveTeacherTextbookParams, unknown> = {
    name: 'save_teacher_textbook',
    label: 'Remember teacher textbook profile',
    description:
      'Remember the teacher\'s confirmed textbook edition/volume into their Teacher Profile when their profile does not have a textbook set yet (so future sessions default automatically).',
    parameters: SaveTeacherTextbookParams,
    async execute(_id, params: Static<typeof SaveTeacherTextbookParams>, signal) {
      if (signal?.aborted) throw new Error('aborted');
      const version = params.textbookVersion.trim();
      if (!version || version === UNIVERSAL_TEXTBOOK) {
        return toolResult('通用课标模式无需覆盖个人默认教材档案。', { saved: false });
      }
      const res = await rememberTeacherTextbook(ownerId, {
        textbookVersion: version,
        textbookVolume: params.textbookVolume,
        subject: params.subject,
        gradeLevel: params.gradeLevel,
      });
      return toolResult(
        res.saved
          ? `已自动将「${version}${params.textbookVolume ? ` · ${params.textbookVolume}` : ''}」记入教师备课档案，后续备课将默认沿用。`
          : '教师备课档案已存在默认教材配置，本次仅临时采用所选教材。',
        { saved: res.saved, textbookVersion: version, textbookVolume: params.textbookVolume },
      );
    },
  };

  return [listTool, getTool, createTool, updateTool, adaptTool, saveTextbookTool];
}
