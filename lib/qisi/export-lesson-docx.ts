import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImportedXmlComponent,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type ParagraphChild,
} from 'docx';
import temml from 'temml';
import { mml2omml } from 'mathml2omml';
import { saveAs } from 'file-saver';
import { cleanStandaloneLatex, repairCorruptedLatex } from '@openmaic/generation/browser';
import type { CalloutTone, LessonCustomBlock, LessonPlanRecord } from './lesson-prep-types';
import { normalizeTextbookVersion } from './textbook-catalog';
import type { SchoolDocxTemplate, WordExportTemplateId } from './k12-production-specs';

const FONT = 'Microsoft YaHei';
const TEAL = '0E7490';
const INK = '1E293B';
const MUTED = '475569';
const BORDER_COLOR = 'CBD5E1';
const SHADE_HEAD = 'EDF6F8';
const SHADE_SOFT = 'F8FAFC';

function cleanMathFallback(text: string): string {
  return (text || '')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\theta/g, 'θ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\pi/g, 'π')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\sin/g, 'sin')
    .replace(/\\cos/g, 'cos')
    .replace(/\\tan/g, 'tan')
    .replace(/\\sqrt\{([^}]*)\}/g, '√($1)')
    .replace(/\^\\circ/g, '°')
    .replace(/\\circ/g, '°');
}

function latexToWordOmmlNode(latex: string): ParagraphChild | null {
  try {
    const trimmed = cleanStandaloneLatex(latex);
    if (!trimmed) return null;
    const rawMml = temml.renderToString(trimmed, { displayMode: false, xml: true });
    const cleanMml = rawMml.replace(/<\/?mpadded[^>]*>/g, '');
    const omml = mml2omml(cleanMml).replace(/\s+xmlns:m="[^"]*"/g, '');
    if (!omml.includes('<m:oMath')) return null;
    return ImportedXmlComponent.fromXmlString(omml) as unknown as ParagraphChild;
  } catch {
    return null;
  }
}

/**
 * Splits a string containing `$...$` or `$$...$$` LaTeX into mixed native
 * Word `TextRun`s and real editable Word `<m:oMath>` equations.
 */
function buildMathAwareRuns(
  rawText: string,
  style: { size?: number; color?: string; bold?: boolean } = {},
): ParagraphChild[] {
  const size = style.size ?? 21;
  const color = style.color ?? INK;
  const bold = style.bold ?? false;
  const out: ParagraphChild[] = [];
  const lines = repairCorruptedLatex(rawText || '').split('\n');

  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      out.push(new TextRun({ text: '', break: 1, size, color, font: FONT }));
    }
    const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > last) {
        out.push(
          new TextRun({
            text: line.slice(last, match.index),
            size,
            color,
            bold,
            font: FONT,
          }),
        );
      }
      const formula = match[1] ?? match[2] ?? '';
      const ommlNode = latexToWordOmmlNode(formula);
      if (ommlNode) {
        out.push(ommlNode);
      } else {
        out.push(
          new TextRun({
            text: cleanMathFallback(formula),
            size,
            color,
            bold,
            font: FONT,
          }),
        );
      }
      last = match.index + match[0].length;
    }
    if (last < line.length) {
      out.push(
        new TextRun({
          text: line.slice(last),
          size,
          color,
          bold,
          font: FONT,
        }),
      );
    }
  });

  if (out.length === 0) {
    out.push(new TextRun({ text: '', size, color, font: FONT }));
  }
  return out;
}

const tableBorders = {
  top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
  left: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
  right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
};

function sectionTitle(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 260, after: 110 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 8, color: TEAL, space: 4 },
    },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 26,
        color: TEAL,
        font: FONT,
      }),
    ],
  });
}

function bodyParagraph(text: string, opts?: { boldPrefix?: string; indentLeft?: number }): Paragraph {
  const children: ParagraphChild[] = [];
  if (opts?.boldPrefix) {
    children.push(
      new TextRun({
        text: opts.boldPrefix,
        bold: true,
        size: 21,
        color: INK,
        font: FONT,
      }),
    );
  }
  children.push(...buildMathAwareRuns(text, { size: 21, color: INK }));
  return new Paragraph({
    spacing: { before: 60, after: 80, line: 340 },
    indent: opts?.indentLeft ? { left: opts.indentLeft } : undefined,
    children,
  });
}

function makeCell(
  text: string,
  opts?: { bold?: boolean; shade?: string; widthPct?: number; color?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType] },
): TableCell {
  return new TableCell({
    width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts?.shade ? { type: ShadingType.CLEAR, fill: opts.shade } : undefined,
    margins: { top: 100, bottom: 100, left: 140, right: 140 },
    children: [
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.LEFT,
        spacing: { before: 20, after: 20, line: 300 },
        children: buildMathAwareRuns(text, {
          bold: opts?.bold,
          size: 20,
          color: opts?.color ?? INK,
        }),
      }),
    ],
  });
}

function calloutLabel(tone?: CalloutTone): { title: string; shade: string; accent: string } {
  switch (tone) {
    case 'difficulty':
      return { title: '教学难点', shade: 'FFFBEB', accent: 'B45309' };
    case 'warning':
      return { title: '易错警示', shade: 'FFF1F2', accent: 'BE123C' };
    case 'reflection':
      return { title: '教后反思', shade: 'ECFDF5', accent: '047857' };
    default:
      return { title: '教学重点', shade: 'ECFEFF', accent: TEAL };
  }
}

function renderCustomBlock(block: LessonCustomBlock, index: number): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  out.push(
    new Paragraph({
      spacing: { before: 180, after: 80 },
      children: [
        new TextRun({
          text: `${index + 1}. ${block.title || '自定义教学模块'}`,
          bold: true,
          size: 22,
          color: INK,
          font: FONT,
        }),
      ],
    }),
  );

  if (block.type === 'blackboard') {
    out.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: [
          new TableRow({
            children: [
              makeCell('主板书（核心概念与公式结构）', { bold: true, shade: SHADE_HEAD, widthPct: 60 }),
              makeCell('副板书（例题演算与易错标注）', { bold: true, shade: SHADE_HEAD, widthPct: 40 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell(block.content || '（空）', { widthPct: 60 }),
              makeCell(block.sideContent || '（空）', { widthPct: 40 }),
            ],
          }),
        ],
      }),
    );
  } else if (block.type === 'exercise') {
    out.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: [
          new TableRow({
            children: [
              makeCell(`随堂例题（难度：${block.difficulty || '提升'}）`, { bold: true, shade: SHADE_HEAD, widthPct: 22 }),
              makeCell(block.question || '（待补充题干）', { widthPct: 78 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('思路与易错点拨', { bold: true, shade: SHADE_SOFT, widthPct: 22 }),
              makeCell(block.hint || '引导学生先分析已知条件与关键隐含关系。', { widthPct: 78 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('参考解析', { bold: true, shade: SHADE_SOFT, widthPct: 22 }),
              makeCell(block.answer || '（待补充解析）', { widthPct: 78 }),
            ],
          }),
        ],
      }),
    );
  } else if (block.type === 'homework') {
    out.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: [
          new TableRow({
            children: [
              makeCell('必做基础题', { bold: true, shade: SHADE_HEAD, widthPct: 20 }),
              makeCell(block.requiredTask || '课本基础巩固习题', { widthPct: 80 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('选做进阶题', { bold: true, shade: SHADE_SOFT, widthPct: 20 }),
              makeCell(block.optionalTask || '变式综合应用题', { widthPct: 80 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('拓展探究题', { bold: true, shade: SHADE_SOFT, widthPct: 20 }),
              makeCell(block.extensionTask || '生活情境或高阶思维迁移题', { widthPct: 80 }),
            ],
          }),
        ],
      }),
    );
  } else if (block.type === 'checklist') {
    for (const item of block.items ?? []) {
      out.push(bodyParagraph(`${item.checked ? '☑' : '☐'} ${item.text}`, { indentLeft: 240 }));
    }
  } else if (block.type === 'table') {
    const cols = block.columns ?? [];
    const rows = block.rows ?? [];
    if (cols.length > 0) {
      out.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: tableBorders,
          rows: [
            new TableRow({
              children: cols.map((col) => makeCell(col, { bold: true, shade: SHADE_HEAD })),
            }),
            ...rows.map(
              (r) =>
                new TableRow({
                  children: cols.map((_, cIdx) => makeCell(r[cIdx] ?? '')),
                }),
            ),
          ],
        }),
      );
    }
  } else if (block.type === 'callout') {
    const meta = calloutLabel(block.tone);
    out.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: [
          new TableRow({
            children: [
              makeCell(`${meta.title}：${block.content || ''}`, {
                shade: meta.shade,
                color: meta.accent,
              }),
            ],
          }),
        ],
      }),
    );
  } else {
    out.push(bodyParagraph(block.content || ''));
  }

  return out;
}

function buildStandardHeaderTable(plan: LessonPlanRecord, includeAdminSignoff: boolean): Table {
  const textbookVersion = normalizeTextbookVersion(plan.textbookVersion);
  const volumeChapter = [plan.textbookVolume, plan.textbookChapter].filter(Boolean).join(' · ') || '—';
  const rows: TableRow[] = [
    new TableRow({
      children: [
        makeCell('课题名称', { bold: true, shade: SHADE_HEAD, widthPct: 16 }),
        makeCell(plan.title, { bold: true, widthPct: 48 }),
        makeCell('学科 / 学段', { bold: true, shade: SHADE_HEAD, widthPct: 16 }),
        makeCell(`${plan.subject} · ${plan.gradeLevel}`, { widthPct: 20 }),
      ],
    }),
    new TableRow({
      children: [
        makeCell('教材版本', { bold: true, shade: SHADE_HEAD, widthPct: 16 }),
        makeCell(textbookVersion, { widthPct: 48 }),
        makeCell('建议课时', { bold: true, shade: SHADE_HEAD, widthPct: 16 }),
        makeCell(`${plan.durationMins} 分钟`, { widthPct: 20 }),
      ],
    }),
    new TableRow({
      children: [
        makeCell('册次 / 章节', { bold: true, shade: SHADE_HEAD, widthPct: 16 }),
        makeCell(volumeChapter, { widthPct: 48 }),
        makeCell('授课班级 / 周次', { bold: true, shade: SHADE_HEAD, widthPct: 16 }),
        makeCell(includeAdminSignoff ? '______班  第___周' : '—', { widthPct: 20 }),
      ],
    }),
  ];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: tableBorders,
    rows,
  });
}

function buildStagesTable(plan: LessonPlanRecord): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: tableBorders,
    rows: [
      new TableRow({
        children: [
          makeCell('教学环节与时长', { bold: true, shade: SHADE_HEAD, widthPct: 18 }),
          makeCell('教师引导与讲授', { bold: true, shade: SHADE_HEAD, widthPct: 30 }),
          makeCell('学生活动与探究', { bold: true, shade: SHADE_HEAD, widthPct: 28 }),
          makeCell('核心设问 / 设计意图', { bold: true, shade: SHADE_HEAD, widthPct: 24 }),
        ],
      }),
      ...plan.lessonStages.map(
        (st, idx) =>
          new TableRow({
            children: [
              makeCell(`${idx + 1}. ${st.stage}\n（${st.duration}）`, { bold: true, shade: SHADE_SOFT, widthPct: 18 }),
              makeCell(st.teacherAction, { widthPct: 30 }),
              makeCell(st.studentActivity, { widthPct: 28 }),
              makeCell(st.keyQuestion, { widthPct: 24 }),
            ],
          }),
      ),
    ],
  });
}

function buildCustomSchoolChildren(
  plan: LessonPlanRecord,
  tpl: SchoolDocxTemplate,
): (Paragraph | Table)[] {
  const textbookVersion = normalizeTextbookVersion(plan.textbookVersion);
  const volumeChapter = [plan.textbookVolume, plan.textbookChapter].filter(Boolean).join(' · ') || '—';
  const fieldValue = (label: string): string => {
    if (/课题/.test(label)) return plan.title;
    if (/学科|科目/.test(label)) return plan.subject;
    if (/年级/.test(label)) return plan.gradeLevel;
    if (/教材/.test(label)) return `${textbookVersion}（${volumeChapter}）`;
    if (/课时/.test(label)) return `${plan.durationMins} 分钟`;
    if (/日期|时间/.test(label)) return new Date().toLocaleDateString('zh-CN');
    return '________________';
  };

  // Pair up header fields into a clean 4-column school table
  const headerRows: TableRow[] = [];
  for (let i = 0; i < tpl.headerFields.length; i += 2) {
    const f1 = tpl.headerFields[i];
    const f2 = tpl.headerFields[i + 1];
    headerRows.push(
      new TableRow({
        children: [
          makeCell(f1, { bold: true, shade: SHADE_HEAD, widthPct: 18 }),
          makeCell(fieldValue(f1), { widthPct: 32 }),
          makeCell(f2 || '备注', { bold: true, shade: SHADE_HEAD, widthPct: 18 }),
          makeCell(f2 ? fieldValue(f2) : '', { widthPct: 32 }),
        ],
      }),
    );
  }

  const children: (Paragraph | Table)[] = [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: tableBorders,
      rows: headerRows,
    }),
  ];

  // Fill every school section cleanly from the lesson plan
  for (const sec of tpl.sections) {
    children.push(sectionTitle(sec));
    if (/目标|核心素养/.test(sec)) {
      plan.learningObjectives.forEach((obj, i) => children.push(bodyParagraph(`${i + 1}. ${obj}`)));
    } else if (/重难点|重点|难点/.test(sec)) {
      plan.subskills.forEach((sk, i) => {
        children.push(bodyParagraph(`${sk.name}（${sk.difficulty}）：${sk.coreConcept}`, { boldPrefix: `${i + 1}. ` }));
        children.push(bodyParagraph(sk.commonMisconception, { boldPrefix: '易错难点：', indentLeft: 240 }));
      });
    } else if (/过程|环节|导入|讲授/.test(sec)) {
      children.push(buildStagesTable(plan));
    } else if (/板书/.test(sec)) {
      const bb = (plan.customBlocks ?? []).find((b) => b.type === 'blackboard');
      if (bb) {
        children.push(...renderCustomBlock(bb, 0));
      } else {
        children.push(
          bodyParagraph(
            `主干知识：${plan.title}\n核心要点：${plan.subskills.map((s) => s.name).join(' → ')}`,
          ),
        );
      }
    } else if (/例题|练习/.test(sec)) {
      const exs = (plan.customBlocks ?? []).filter((b) => b.type === 'exercise');
      if (exs.length > 0) {
        exs.forEach((b, i) => children.push(...renderCustomBlock(b, i)));
      } else {
        children.push(bodyParagraph(plan.differentiation.standard.task, { boldPrefix: '随堂核心任务：' }));
      }
    } else if (/作业/.test(sec)) {
      const hw = (plan.customBlocks ?? []).find((b) => b.type === 'homework');
      if (hw) {
        children.push(...renderCustomBlock(hw, 0));
      } else {
        children.push(
          bodyParagraph(plan.differentiation.foundation.task, { boldPrefix: '基础必做：' }),
          bodyParagraph(plan.differentiation.standard.task, { boldPrefix: '标准进阶：' }),
          bodyParagraph(plan.differentiation.advanced.task, { boldPrefix: '拓展挑战：' }),
        );
      }
    } else if (/反思/.test(sec)) {
      const ref = (plan.customBlocks ?? []).find((b) => b.type === 'callout' && b.tone === 'reflection');
      children.push(bodyParagraph(ref?.content || '（课后填写：本节课学生迷思突破情况与改进方向）'));
    } else {
      children.push(bodyParagraph(plan.socraticGuidelines));
    }
  }

  return children;
}

export interface ExportLessonDocxOptions {
  readonly templateId?: WordExportTemplateId;
  readonly schoolTemplate?: SchoolDocxTemplate | null;
}

/**
 * Exports a Qisi AI structured lesson plan into a standard, print-ready `.docx`
 * Word document with native editable OMML mathematical equations and support for
 * 3 built-in templates + uploaded custom school `.docx` template cloning.
 */
export async function exportLessonPlanDocx(
  plan: LessonPlanRecord,
  options?: ExportLessonDocxOptions,
): Promise<void> {
  const templateId = options?.templateId ?? 'standard_table';
  const schoolTemplate = options?.schoolTemplate ?? null;

  const docTitleSuffix =
    templateId === 'guided_sheet'
      ? '学生导学案'
      : templateId === 'detailed_literacy'
        ? '新课标核心素养详案'
        : templateId === 'custom_school' && schoolTemplate
          ? schoolTemplate.name
          : '教学设计教案';

  const children: (Paragraph | Table)[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 120 },
      children: [
        new TextRun({
          text: `${plan.title} — ${docTitleSuffix}`,
          bold: true,
          size: 34,
          color: INK,
          font: FONT,
        }),
      ],
    }),
  ];

  if (templateId === 'custom_school' && schoolTemplate) {
    children.push(...buildCustomSchoolChildren(plan, schoolTemplate));
  } else if (templateId === 'guided_sheet') {
    // 导学案模式：聚焦学生预习 + 课堂合作探究 + 当堂分层检测 + 课后反思
    children.push(buildStandardHeaderTable(plan, true));
    children.push(sectionTitle('一、学习目标（我要学会什么）'));
    plan.learningObjectives.forEach((obj, i) => children.push(bodyParagraph(`${i + 1}. ${obj}`)));

    children.push(sectionTitle('二、课前预习与知识唤醒'));
    plan.subskills.slice(0, 2).forEach((sk, i) => {
      children.push(bodyParagraph(sk.coreConcept, { boldPrefix: `【预习导学 ${i + 1}】${sk.name}：` }));
      children.push(bodyParagraph(sk.hingeQuestion, { boldPrefix: '思考问题：', indentLeft: 240 }));
    });

    children.push(sectionTitle('三、课堂合作探究单'));
    plan.lessonStages.forEach((st, idx) => {
      children.push(bodyParagraph(st.studentActivity, { boldPrefix: `探究任务 ${idx + 1}（${st.stage} · ${st.duration}）：` }));
      children.push(bodyParagraph(st.keyQuestion, { boldPrefix: '核心思考：', indentLeft: 240 }));
    });

    children.push(sectionTitle('四、当堂分层检测'));
    children.push(
      bodyParagraph(plan.differentiation.foundation.task, { boldPrefix: '★ 基础过关：' }),
      bodyParagraph(plan.differentiation.standard.task, { boldPrefix: '★★ 能力提升：' }),
      bodyParagraph(plan.differentiation.advanced.task, { boldPrefix: '★★★ 拓展挑战：' }),
    );
    const exercises = (plan.customBlocks ?? []).filter((b) => b.type === 'exercise');
    exercises.forEach((ex, i) => children.push(...renderCustomBlock(ex, i)));

    children.push(sectionTitle('五、我的课堂收获与错题反思'));
    children.push(bodyParagraph('1. 本节课我掌握得最好的知识点是：____________________________________'));
    children.push(bodyParagraph('2. 我还需要再巩固的易错点是：________________________________________'));
  } else {
    // standard_table (教务处标准表格式) or detailed_literacy (新课标核心素养详案式)
    const isStandard = templateId === 'standard_table';
    children.push(buildStandardHeaderTable(plan, isStandard));

    children.push(sectionTitle('一、核心学习目标'));
    plan.learningObjectives.forEach((obj, i) => children.push(bodyParagraph(`${i + 1}. ${obj}`)));

    children.push(sectionTitle(isStandard ? '二、教学重难点与迷思突破' : '二、核心子技能图谱、迷思诊断与枢纽追问'));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: [
          new TableRow({
            children: [
              makeCell('知识点 / 子技能', { bold: true, shade: SHADE_HEAD, widthPct: 20 }),
              makeCell('核心概念', { bold: true, shade: SHADE_HEAD, widthPct: 28 }),
              makeCell('典型易错迷思', { bold: true, shade: SHADE_HEAD, widthPct: 26 }),
              makeCell('枢纽追问', { bold: true, shade: SHADE_HEAD, widthPct: 26 }),
            ],
          }),
          ...plan.subskills.map(
            (sk) =>
              new TableRow({
                children: [
                  makeCell(`${sk.name}（${sk.difficulty}）`, { bold: true, shade: SHADE_SOFT, widthPct: 20 }),
                  makeCell(sk.coreConcept, { widthPct: 28 }),
                  makeCell(sk.commonMisconception, { widthPct: 26 }),
                  makeCell(sk.hingeQuestion, { widthPct: 26 }),
                ],
              }),
          ),
        ],
      }),
    );

    children.push(sectionTitle('三、课堂教学过程设计'));
    children.push(buildStagesTable(plan));

    children.push(sectionTitle('四、差异化分层教学脚手架'));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: [
          new TableRow({
            children: [
              makeCell('分层', { bold: true, shade: SHADE_HEAD, widthPct: 16 }),
              makeCell('适用学情', { bold: true, shade: SHADE_HEAD, widthPct: 24 }),
              makeCell('教学脚手架', { bold: true, shade: SHADE_HEAD, widthPct: 30 }),
              makeCell('分层任务', { bold: true, shade: SHADE_HEAD, widthPct: 30 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('基础巩固层', { bold: true, shade: SHADE_SOFT, widthPct: 16 }),
              makeCell(plan.differentiation.foundation.target, { widthPct: 24 }),
              makeCell(plan.differentiation.foundation.scaffold, { widthPct: 30 }),
              makeCell(plan.differentiation.foundation.task, { widthPct: 30 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('标准进阶层', { bold: true, shade: SHADE_SOFT, widthPct: 16 }),
              makeCell(plan.differentiation.standard.target, { widthPct: 24 }),
              makeCell(plan.differentiation.standard.scaffold, { widthPct: 30 }),
              makeCell(plan.differentiation.standard.task, { widthPct: 30 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('拓展挑战层', { bold: true, shade: SHADE_SOFT, widthPct: 16 }),
              makeCell(plan.differentiation.advanced.target, { widthPct: 24 }),
              makeCell(plan.differentiation.advanced.scaffold, { widthPct: 30 }),
              makeCell(plan.differentiation.advanced.task, { widthPct: 30 }),
            ],
          }),
        ],
      }),
    );

    if (!isStandard) {
      children.push(sectionTitle('五、课堂启发式设问与苏格拉底引导守则'));
      children.push(bodyParagraph(plan.socraticGuidelines));
    }

    if (plan.customBlocks && plan.customBlocks.length > 0) {
      children.push(sectionTitle(isStandard ? '五、板书、随堂例题与分层作业' : '六、板书、随堂例题与扩展教学模块'));
      plan.customBlocks.forEach((b, idx) => {
        children.push(...renderCustomBlock(b, idx));
      });
    }

    if (isStandard) {
      children.push(
        new Paragraph({ spacing: { before: 220, after: 60 } }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: tableBorders,
          rows: [
            new TableRow({
              children: [
                makeCell('教后反思', { bold: true, shade: SHADE_HEAD, widthPct: 16 }),
                makeCell('（课后记录学生达成度与改进措施）', { widthPct: 84 }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('备课教师签字', { bold: true, shade: SHADE_SOFT, widthPct: 16 }),
                makeCell('____________        教研组长审阅：____________        日期：____年__月__日', { widthPct: 84 }),
              ],
            }),
          ],
        }),
      );
    }
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 220 },
      children: [
        new TextRun({
          text: `由 Qisi AI 智能备课工作台生成（含 Word 原生公式） · ${new Date().toLocaleDateString('zh-CN')}`,
          size: 17,
          color: MUTED,
          font: FONT,
        }),
      ],
    }),
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1080, bottom: 1080, left: 1120, right: 1120 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeTitle = plan.title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) || '教案';
  const versionTag = normalizeTextbookVersion(plan.textbookVersion).replace(/[（(][^）)]*[）)]/g, '');
  saveAs(blob, `《${safeTitle}》_${versionTag}_${docTitleSuffix}.docx`);
}
