import 'server-only';

import JSZip from 'jszip';
import type { SchoolDocxTemplate, UploadedMaterialIntent } from './k12-production-specs';

const ARK_CODING_ENDPOINT = 'https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions';
const ARK_MODEL = 'ark-code-latest';

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function stripXmlToParagraphs(xml: string): string[] {
  const paras: string[] = [];
  const pMatches = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
  for (const pXml of pMatches) {
    const runs = pXml.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g) ?? [];
    const text = runs
      .map((r) => decodeXmlEntities(r.replace(/^<w:t\b[^>]*>|<\/w:t>$/g, '')))
      .join('')
      .trim();
    if (text) paras.push(text);
  }
  return paras;
}

/**
 * Extracts clean readable plain text (including tables and paragraphs) from a
 * `.docx` file using the already-installed `jszip` package (zero extra deps).
 */
export async function extractDocxTextFromBuffer(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('未能解析该 Word (.docx) 文件正文，请确认文件未损坏且非旧版 .doc 格式。');
  }
  const xml = await docFile.async('string');
  const paragraphs = stripXmlToParagraphs(xml);
  return paragraphs.join('\n').trim();
}

/**
 * Parses a teacher's uploaded school blank/historical `.docx` lesson plan
 * template and extracts its table metadata fields & major section headings
 * so Qisi AI can export future lesson plans directly matching their school format.
 */
export async function parseSchoolDocxTemplate(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string,
): Promise<SchoolDocxTemplate> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('无法读取该 Word 模板，请上传标准 .docx 格式的本校教案模板。');
  }
  const xml = await docFile.async('string');

  const headerFields: string[] = [];
  const sections: string[] = [];
  const seenHeaders = new Set<string>();
  const seenSections = new Set<string>();

  const HEADER_HINTS =
    /^(课题|授课班级|班级|学科|科目|年级|课时|授课时间|日期|周次|节次|授课教师|教师|教材|教材版本|课型|备课人|教研组长|审阅|签字)$/;
  const SECTION_HINTS =
    /(教学目标|学习目标|核心素养|教学重点|教学难点|重难点|教学准备|教具|学情分析|教学过程|教学环节|课堂导入|新课讲授|例题|随堂练习|课堂小结|板书设计|作业布置|分层作业|教学反思|课后反思|设计意图)/;

  // Inspect table cells first (most school templates are Word tables)
  const cells = xml.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) ?? [];
  for (const cell of cells) {
    const text = stripXmlToParagraphs(cell).join(' ').replace(/[:：]\s*$/, '').trim();
    if (!text || text.length > 24) continue;
    if (HEADER_HINTS.test(text) && !seenHeaders.has(text)) {
      seenHeaders.add(text);
      headerFields.push(text);
    } else if (SECTION_HINTS.test(text) && !seenSections.has(text)) {
      seenSections.add(text);
      sections.push(text);
    }
  }

  // Also scan standalone paragraphs for section headings
  const allParas = stripXmlToParagraphs(xml);
  for (const para of allParas) {
    const cleaned = para.replace(/^[一二三四五六七八九十\d]+[、.．)\s]+/, '').replace(/[:：]\s*$/, '').trim();
    if (!cleaned || cleaned.length > 26) continue;
    if (SECTION_HINTS.test(cleaned) && !seenSections.has(cleaned)) {
      seenSections.add(cleaned);
      sections.push(cleaned);
    }
  }

  const finalHeaders =
    headerFields.length >= 2
      ? headerFields.slice(0, 10)
      : ['课题', '学科', '授课班级', '教材版本', '课时', '授课教师'];
  const finalSections =
    sections.length >= 2
      ? sections.slice(0, 12)
      : ['教学目标', '教学重难点', '教学过程', '随堂例题与练习', '板书设计', '分层作业', '教学反思'];

  const cleanName = fileName.replace(/\.docx$/i, '').trim().slice(0, 32) || '本校教案模板';
  return {
    id: `tpl_${Date.now().toString(36)}`,
    name: cleanName,
    fileName,
    headerFields: finalHeaders,
    sections: finalSections,
    uploadedAt: new Date().toISOString(),
  };
}

/**
 * Extracts structured Chinese text, LaTeX math formulas, and diagram notes from
 * an uploaded textbook page photo or Olympiad/exam question screenshot using
 * the configured multimodal Volcengine Ark Vision API.
 */
export async function extractImageContentWithArkVision(params: {
  dataUrl: string;
  intent: UploadedMaterialIntent;
  fileName?: string;
}): Promise<string> {
  const apiKey = process.env.ARK_API_KEY;
  if (!apiKey) {
    throw new Error('服务器未配置视觉识图 API Key，请改用文字粘贴题目或上传文本/PDF。');
  }

  const instructionByIntent: Record<UploadedMaterialIntent, string> = {
    textbook_page:
      '这是一张 K12 纸质课本或教材原页照片。请逐段精准抄录其中的标题、定义、例题、演示实验步骤、课本栏目（如想想议议/做一做）与公式（公式用标准 $...$ LaTeX），并用【课本配图说明】简述插图内容，严禁遗漏或自行篡改原书文字。',
    must_teach_question:
      '这是一张老师上传的课堂必讲题目/压轴题/奥赛题截图。请一字不差地精准转录题干、选项、已知条件与全部数学/物理/化学公式（用标准 $...$ LaTeX），如果题中含有几何图/函数图/受力图/电路图，请额外用【原题图示说明】精确描述图形中的所有字母、角度、边长与位置关系。',
    reference:
      '这是一张教学参考资料截图或照片。请准确提取核心文字内容、数据与公式（用 $...$ LaTeX）。',
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    const res = await fetch(ARK_CODING_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: ARK_MODEL,
        temperature: 0.1,
        thinking: { type: 'disabled' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: instructionByIntent[params.intent] },
              { type: 'image_url', image_url: { url: params.dataUrl } },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`视觉识图服务暂不可用（HTTP ${res.status}）${errText ? `: ${errText.slice(0, 120)}` : ''}`);
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = payload.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) {
      throw new Error('未能从该图片中识别到有效文字或题目，请确保照片清晰、光线充足。');
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}
