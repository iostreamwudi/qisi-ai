import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import type { CalloutTone, LessonCustomBlock, LessonPlanRecord } from './lesson-prep-types';
import { normalizeTextbookVersion } from './textbook-catalog';

const FONT = 'Microsoft YaHei';
const TEAL = '0E7490';
const INK = '1E293B';
const MUTED = '475569';
const BORDER_COLOR = 'CBD5E1';
const SHADE_HEAD = 'EDF6F8';
const SHADE_SOFT = 'F8FAFC';

function cleanMath(text: string): string {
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
    spacing: { before: 280, after: 120 },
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
  const children: TextRun[] = [];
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
  const lines = cleanMath(text).split('\n');
  lines.forEach((line, idx) => {
    children.push(
      new TextRun({
        text: line,
        size: 21,
        color: INK,
        font: FONT,
        break: idx > 0 ? 1 : 0,
      }),
    );
  });
  return new Paragraph({
    spacing: { before: 60, after: 80, line: 340 },
    indent: opts?.indentLeft ? { left: opts.indentLeft } : undefined,
    children,
  });
}

function makeCell(
  text: string,
  opts?: { bold?: boolean; header?: boolean; shade?: string; widthPct?: number },
): TableCell {
  const lines = cleanMath(text).split('\n');
  return new TableCell({
    width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts?.header
      ? { type: ShadingType.CLEAR, fill: SHADE_HEAD }
      : opts?.shade
        ? { type: ShadingType.CLEAR, fill: opts.shade }
        : undefined,
    margins: { top: 100, bottom: 100, left: 140, right: 140 },
    children: [
      new Paragraph({
        spacing: { before: 20, after: 20, line: 300 },
        children: lines.map(
          (line, idx) =>
            new TextRun({
              text: line,
              bold: opts?.bold || opts?.header,
              size: opts?.header ? 20 : 19,
              color: opts?.header ? TEAL : INK,
              font: FONT,
              break: idx > 0 ? 1 : 0,
            }),
        ),
      }),
    ],
  });
}

function renderCustomBlockToDocx(block: LessonCustomBlock, idx: number): Array<Paragraph | Table> {
  const out: Array<Paragraph | Table> = [];
  out.push(
    new Paragraph({
      spacing: { before: 180, after: 80 },
      children: [
        new TextRun({
          text: `${idx + 1}. ${block.title}`,
          bold: true,
          size: 22,
          color: INK,
          font: FONT,
        }),
      ],
    }),
  );

  switch (block.type) {
    case 'blackboard':
      out.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: tableBorders,
          rows: [
            new TableRow({
              children: [
                makeCell('主板书区（核心脉络与结论）', { header: true, widthPct: 62 }),
                makeCell('副板书区（例题演算与草稿）', { header: true, widthPct: 38 }),
              ],
            }),
            new TableRow({
              children: [
                makeCell(block.content || '（无）', { widthPct: 62 }),
                makeCell(block.sideContent || '（留白机动演算）', { widthPct: 38 }),
              ],
            }),
          ],
        }),
      );
      break;
    case 'exercise':
      out.push(
        bodyParagraph(block.question || '', {
          boldPrefix: `【随堂例题 · ${block.difficulty ?? '提升'}】`,
        }),
      );
      if (block.hint) out.push(bodyParagraph(block.hint, { boldPrefix: '易错点拨：', indentLeft: 240 }));
      if (block.answer) out.push(bodyParagraph(block.answer, { boldPrefix: '参考解析：', indentLeft: 240 }));
      break;
    case 'checklist':
      for (const item of block.items ?? []) {
        out.push(bodyParagraph(`${item.checked ? '☑' : '☐'} ${item.text}`, { indentLeft: 240 }));
      }
      break;
    case 'table': {
      const cols = block.columns ?? [];
      const rows = block.rows ?? [];
      if (cols.length > 0) {
        out.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: tableBorders,
            rows: [
              new TableRow({
                children: cols.map((c) => makeCell(c, { header: true })),
              }),
              ...rows.map(
                (r, rIdx) =>
                  new TableRow({
                    children: cols.map((_, ci) =>
                      makeCell(r[ci] ?? '', { shade: rIdx % 2 === 1 ? SHADE_SOFT : undefined }),
                    ),
                  }),
              ),
            ],
          }),
        );
      }
      break;
    }
    case 'callout': {
      const toneLabel: Record<CalloutTone, string> = {
        keypoint: '教学重点',
        difficulty: '教学难点',
        warning: '易错警示',
        reflection: '教后反思',
      };
      out.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
            right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
            left: { style: BorderStyle.SINGLE, size: 18, color: TEAL },
          },
          rows: [
            new TableRow({
              children: [
                makeCell(`【${toneLabel[block.tone ?? 'keypoint']}】\n${block.content || ''}`, {
                  shade: SHADE_SOFT,
                }),
              ],
            }),
          ],
        }),
      );
      break;
    }
    case 'homework':
      if (block.requiredTask) out.push(bodyParagraph(block.requiredTask, { boldPrefix: '必做巩固：', indentLeft: 240 }));
      if (block.optionalTask) out.push(bodyParagraph(block.optionalTask, { boldPrefix: '选做提升：', indentLeft: 240 }));
      if (block.extensionTask) out.push(bodyParagraph(block.extensionTask, { boldPrefix: '实践拓展：', indentLeft: 240 }));
      break;
    case 'richtext':
    default:
      out.push(bodyParagraph(block.content || ''));
      break;
  }

  return out;
}

export async function exportLessonPlanDocx(plan: LessonPlanRecord): Promise<void> {
  const children: Array<Paragraph | Table> = [];

  // Title header
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 40, after: 120 },
      children: [
        new TextRun({
          text: plan.title,
          bold: true,
          size: 36,
          color: INK,
          font: FONT,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: 'Qisi AI 教师标准教案',
          size: 20,
          color: MUTED,
          font: FONT,
        }),
      ],
    }),
  );

  // Basic metadata table
  const dateStr = plan.updatedAt ? new Date(plan.updatedAt).toLocaleDateString('zh-CN') : '';
  const textbookVersion = normalizeTextbookVersion(plan.textbookVersion);
  const volumeChapter = [plan.textbookVolume?.trim(), plan.textbookChapter?.trim()]
    .filter(Boolean)
    .join(' · ');
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: tableBorders,
      rows: [
        new TableRow({
          children: [
            makeCell('学科', { header: true, widthPct: 16 }),
            makeCell(plan.subject, { widthPct: 34 }),
            makeCell('学段 / 年级', { header: true, widthPct: 16 }),
            makeCell(plan.gradeLevel, { widthPct: 34 }),
          ],
        }),
        new TableRow({
          children: [
            makeCell('教材版本', { header: true, widthPct: 16 }),
            makeCell(textbookVersion, { widthPct: 34 }),
            makeCell('册次 / 章节', { header: true, widthPct: 16 }),
            makeCell(volumeChapter || '—', { widthPct: 34 }),
          ],
        }),
        new TableRow({
          children: [
            makeCell('计划课时', { header: true, widthPct: 16 }),
            makeCell(`${plan.durationMins} 分钟`, { widthPct: 34 }),
            makeCell('更新日期', { header: true, widthPct: 16 }),
            makeCell(dateStr || '—', { widthPct: 34 }),
          ],
        }),
      ],
    }),
  );

  // 1. Learning objectives
  children.push(sectionTitle('一、核心学习目标'));
  plan.learningObjectives.forEach((obj, i) => {
    children.push(bodyParagraph(obj, { boldPrefix: `${i + 1}. ` }));
  });

  // 2. Subskills table
  children.push(sectionTitle('二、子技能拆解、常见迷思与枢纽追问'));
  if (plan.subskills.length > 0) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: [
          new TableRow({
            children: [
              makeCell('子技能 / 难度', { header: true, widthPct: 22 }),
              makeCell('核心知识要点', { header: true, widthPct: 26 }),
              makeCell('学生常见迷思', { header: true, widthPct: 26 }),
              makeCell('课堂枢纽追问', { header: true, widthPct: 26 }),
            ],
          }),
          ...plan.subskills.map(
            (sk, idx) =>
              new TableRow({
                children: [
                  makeCell(`${idx + 1}. ${sk.name}\n（${sk.difficulty}）`, {
                    bold: true,
                    widthPct: 22,
                    shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                  }),
                  makeCell(sk.coreConcept, {
                    widthPct: 26,
                    shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                  }),
                  makeCell(sk.commonMisconception, {
                    widthPct: 26,
                    shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                  }),
                  makeCell(sk.hingeQuestion, {
                    widthPct: 26,
                    shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                  }),
                ],
              }),
          ),
        ],
      }),
    );
  }

  // 3. Lesson stages timeline table
  children.push(sectionTitle('三、课堂推进节拍设计'));
  if (plan.lessonStages.length > 0) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: [
          new TableRow({
            children: [
              makeCell('教学阶段 / 时长', { header: true, widthPct: 20 }),
              makeCell('教师引导动作', { header: true, widthPct: 28 }),
              makeCell('学生课堂活动', { header: true, widthPct: 28 }),
              makeCell('核心启发设问', { header: true, widthPct: 24 }),
            ],
          }),
          ...plan.lessonStages.map(
            (st, idx) =>
              new TableRow({
                children: [
                  makeCell(`阶段 ${idx + 1}：${st.stage}\n（${st.duration}）`, {
                    bold: true,
                    widthPct: 20,
                    shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                  }),
                  makeCell(st.teacherAction, {
                    widthPct: 28,
                    shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                  }),
                  makeCell(st.studentActivity, {
                    widthPct: 28,
                    shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                  }),
                  makeCell(st.keyQuestion, {
                    widthPct: 24,
                    shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                  }),
                ],
              }),
          ),
        ],
      }),
    );
  }

  // 4. Differentiation table
  children.push(sectionTitle('四、三层差异化教学脚手架'));
  const tiers = [
    { label: '基础巩固层', data: plan.differentiation.foundation },
    { label: '标准进阶层', data: plan.differentiation.standard },
    { label: '拓展挑战层', data: plan.differentiation.advanced },
  ];
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: tableBorders,
      rows: [
        new TableRow({
          children: [
            makeCell('分层对象', { header: true, widthPct: 16 }),
            makeCell('学情画像', { header: true, widthPct: 28 }),
            makeCell('支架工具 / 提示卡', { header: true, widthPct: 28 }),
            makeCell('核心任务', { header: true, widthPct: 28 }),
          ],
        }),
        ...tiers.map(
          (t, idx) =>
            new TableRow({
              children: [
                makeCell(t.label, {
                  bold: true,
                  widthPct: 16,
                  shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                }),
                makeCell(t.data?.target ?? '', {
                  widthPct: 28,
                  shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                }),
                makeCell(t.data?.scaffold ?? '', {
                  widthPct: 28,
                  shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                }),
                makeCell(t.data?.task ?? '', {
                  widthPct: 28,
                  shade: idx % 2 === 1 ? SHADE_SOFT : undefined,
                }),
              ],
            }),
        ),
      ],
    }),
  );

  // 5. Heuristic guidelines
  if (plan.socraticGuidelines?.trim()) {
    children.push(sectionTitle('五、课堂启发式设问与引导策略'));
    plan.socraticGuidelines
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => children.push(bodyParagraph(line)));
  }

  // 6. Custom blocks
  if (plan.customBlocks && plan.customBlocks.length > 0) {
    children.push(sectionTitle('六、扩展教案模块与教学控件'));
    plan.customBlocks.forEach((blk, idx) => {
      children.push(...renderCustomBlockToDocx(blk, idx));
    });
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeName = (plan.title || 'Qisi-AI-教案').replace(/[\\/:*?"<>|]/g, '_');
  saveAs(blob, `${safeName}-教案.docx`);
}
