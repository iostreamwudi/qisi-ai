import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  TextRun,
} from 'docx';
import { saveAs } from 'file-saver';
import type { Scene } from '@/lib/types/stage';
import type { SpeechAction } from '@/lib/types/action';

const FONT = 'Microsoft YaHei';
const TEAL = '0E7490';
const INK = '1E293B';
const MUTED = '64748B';

export async function exportTeacherScriptDocx(
  courseTitle: string,
  scenes: readonly Scene[],
): Promise<{ pageCount: number; charCount: number }> {
  const ordered = [...scenes].sort((a, b) => a.order - b.order);
  let totalChars = 0;
  let totalParagraphs = 0;

  const pageEntries = ordered.map((scene, idx) => {
    const speeches = (scene.actions ?? [])
      .filter(
        (a): a is SpeechAction =>
          a.type === 'speech' && typeof a.text === 'string' && a.text.trim().length > 0,
      )
      .map((a) => a.text.trim());
    const chars = speeches.reduce((acc, s) => acc + s.length, 0);
    totalChars += chars;
    totalParagraphs += speeches.length;
    return {
      index: idx + 1,
      title: scene.title || `第 ${idx + 1} 页`,
      speeches,
      chars,
    };
  });

  const estMinutes = Math.max(1, Math.round(totalChars / 220));
  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 40, after: 100 },
      children: [
        new TextRun({
          text: `${courseTitle || '备课课件'} — 教师逐字授课稿`,
          bold: true,
          size: 34,
          color: INK,
          font: FONT,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
      children: [
        new TextRun({
          text: `共 ${pageEntries.length} 页课件 · ${totalParagraphs} 段讲稿 · 约 ${totalChars} 字（按正常语速预计讲授 ${estMinutes} 分钟）`,
          size: 20,
          color: MUTED,
          font: FONT,
        }),
      ],
    }),
  ];

  for (const entry of pageEntries) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 260, after: 100 },
        shading: { type: ShadingType.CLEAR, fill: 'EDF6F8' },
        border: {
          left: { style: BorderStyle.SINGLE, size: 16, color: TEAL, space: 6 },
        },
        children: [
          new TextRun({
            text: ` 第 ${String(entry.index).padStart(2, '0')} 页 · ${entry.title} `,
            bold: true,
            size: 24,
            color: TEAL,
            font: FONT,
          }),
          new TextRun({
            text: `（${entry.speeches.length} 段 · 约 ${entry.chars} 字）`,
            size: 19,
            color: MUTED,
            font: FONT,
          }),
        ],
      }),
    );

    if (entry.speeches.length === 0) {
      children.push(
        new Paragraph({
          spacing: { before: 60, after: 80 },
          children: [
            new TextRun({
              text: '（本页暂无授课讲稿）',
              italics: true,
              size: 20,
              color: MUTED,
              font: FONT,
            }),
          ],
        }),
      );
      continue;
    }

    entry.speeches.forEach((para, pIdx) => {
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 100, line: 360 },
          children: [
            new TextRun({
              text: `[${String(pIdx + 1).padStart(2, '0')}] `,
              bold: true,
              size: 21,
              color: TEAL,
              font: FONT,
            }),
            new TextRun({
              text: para,
              size: 21,
              color: INK,
              font: FONT,
            }),
          ],
        }),
      );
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
  const safeName = (courseTitle || 'Qisi-AI-课件').replace(/[\\/:*?"<>|]/g, '_');
  saveAs(blob, `${safeName}-教师逐字授课稿.docx`);
  return { pageCount: pageEntries.length, charCount: totalChars };
}
