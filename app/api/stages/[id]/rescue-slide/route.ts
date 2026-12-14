import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import type { PPTElement, Slide } from '@openmaic/dsl';
import {
  normalizeProseInlineMathHtml,
  parseJsonResponse,
  processLatexElements,
  sanitizeSlideElements,
} from '@openmaic/generation';
import { withRequestOwner } from '@/lib/server/identity/with-owner';
import { checkRateLimit } from '@/lib/qisi/rate-limit';
import { extractImageContentWithArkVision } from '@/lib/qisi/docx-and-vision-parser';
import {
  K12_BLUEPRINT_PROMPT_BLOCK,
  K12_SLIDE_BLUEPRINTS,
  pickNextBlueprint,
  type SlideBlueprintId,
} from '@/lib/qisi/k12-slide-blueprints';
import { recordTelemetryEvent } from '@/lib/qisi/telemetry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RescueMode = 'redraw' | 'shorten' | 'relayout' | 'insert_question';

function getArkConfig() {
  const apiKey = process.env.ARK_API_KEY?.trim();
  const baseUrl = (
    process.env.ARK_BASE_URL?.trim() || 'https://ark.cn-beijing.volces.com/api/coding/v3'
  ).replace(/\/$/, '');
  const model = process.env.ARK_MODEL?.trim() || 'ark-code-latest';
  if (!apiKey) throw new Error('未配置 ARK_API_KEY，无法调用 AI 急救服务。');
  return { apiKey, baseUrl, model };
}

async function callArkJson(system: string, user: string): Promise<Record<string, unknown>> {
  const { apiKey, baseUrl, model } = getArkConfig();
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.45,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`AI 服务响应异常（HTTP ${res.status}）：${body.slice(0, 160)}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = (data.choices?.[0]?.message?.content ?? '').trim();
  const parsed = parseJsonResponse<Record<string, unknown>>(raw);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('AI 返回的幻灯片 JSON 格式异常，请重试。');
  }
  return parsed;
}

function escHtml(s: string): string {
  const escaped = s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');
  return normalizeProseInlineMathHtml(escaped);
}

function buildDeterministicExerciseSlide(params: {
  title: string;
  stem: string;
  hint: string;
  steps: string[];
  finalAnswer: string;
  attachImageDataUrl?: string;
  canvasBg?: string;
}): Slide {
  const bg = params.canvasBg || '#FFFBF2';
  const hasImg = Boolean(params.attachImageDataUrl?.startsWith('data:image/'));
  const elements: PPTElement[] = [
    // Title pill + heading
    {
      id: `qisi_ex_badge_${Date.now().toString(36)}`,
      type: 'shape',
      left: 56,
      top: 34,
      width: 112,
      height: 32,
      rotate: 0,
      viewBox: [200, 60],
      path: 'M 30 0 L 170 0 Q 200 0 200 30 Q 200 60 170 60 L 30 60 Q 0 60 0 30 Q 0 0 30 0 Z',
      fill: '#0E7490',
      fixedRatio: false,
      text: {
        content:
          '<p style="text-align:center;font-size:13px;font-weight:700;color:#FFFFFF;">典例精讲</p>',
        defaultFontName: 'Noto Sans SC',
        defaultColor: '#FFFFFF',
        align: 'middle',
      },
    } as PPTElement,
    {
      id: `qisi_ex_title_${Date.now().toString(36)}`,
      type: 'text',
      left: 180,
      top: 28,
      width: 760,
      height: 46,
      rotate: 0,
      defaultFontName: 'LXGW WenKai',
      defaultColor: '#243447',
      content: `<p style="font-size:26px;font-weight:700;color:#243447;">${escHtml(params.title)}</p>`,
    } as PPTElement,
    // Stem card background
    {
      id: `qisi_ex_stem_bg_${Date.now().toString(36)}`,
      type: 'shape',
      left: 56,
      top: 90,
      width: 888,
      height: 158,
      rotate: 0,
      viewBox: [200, 100],
      path: 'M 14 0 L 186 0 Q 200 0 200 14 L 200 86 Q 200 100 186 100 L 14 100 Q 0 100 0 86 L 0 14 Q 0 0 14 0 Z',
      fill: '#FFFFFF',
      outline: { color: '#D3E1F2', width: 2, style: 'solid' },
      fixedRatio: false,
    } as PPTElement,
    {
      id: `qisi_ex_stem_txt_${Date.now().toString(36)}`,
      type: 'text',
      left: 74,
      top: 102,
      width: hasImg ? 610 : 852,
      height: 136,
      rotate: 0,
      defaultFontName: 'Noto Sans SC',
      defaultColor: '#1E293B',
      content:
        `<p style="font-size:13px;font-weight:700;color:#0E7490;">📌 随堂原题（请先独立思考）</p>` +
        `<p style="font-size:16px;line-height:1.5;color:#1E293B;">${escHtml(params.stem)}</p>`,
    } as PPTElement,
  ];

  if (hasImg && params.attachImageDataUrl) {
    elements.push({
      id: `qisi_ex_orig_img_${Date.now().toString(36)}`,
      type: 'image',
      src: params.attachImageDataUrl,
      left: 702,
      top: 102,
      width: 224,
      height: 134,
      rotate: 0,
      fixedRatio: true,
    } as PPTElement);
  }

  // Bottom-left: Hint card
  elements.push(
    {
      id: `qisi_ex_hint_bg_${Date.now().toString(36)}`,
      type: 'shape',
      left: 56,
      top: 266,
      width: 316,
      height: 254,
      rotate: 0,
      viewBox: [200, 160],
      path: 'M 14 0 L 186 0 Q 200 0 200 14 L 200 146 Q 200 160 186 160 L 14 160 Q 0 160 0 146 L 0 14 Q 0 0 14 0 Z',
      fill: '#FFF8EB',
      outline: { color: '#F3D4A0', width: 2, style: 'solid' },
      fixedRatio: false,
    } as PPTElement,
    {
      id: `qisi_ex_hint_txt_${Date.now().toString(36)}`,
      type: 'text',
      left: 74,
      top: 280,
      width: 280,
      height: 226,
      rotate: 0,
      defaultFontName: 'Noto Sans SC',
      defaultColor: '#5C4024',
      content:
        `<p style="font-size:15px;font-weight:700;color:#C26D1F;">💡 思路点拨</p>` +
        `<p style="font-size:15px;line-height:1.55;color:#5C4024;">${escHtml(params.hint)}</p>`,
    } as PPTElement,
  );

  // Bottom-right: Step-by-step click-to-reveal Answer Card!
  const stepLines = params.steps
    .slice(0, 4)
    .map((st, idx) => `<p style="font-size:15px;line-height:1.5;color:#1E3A34;">${idx + 1}. ${escHtml(st)}</p>`)
    .join('');

  elements.push(
    {
      id: `qisi_ex_ans_bg_${Date.now().toString(36)}`,
      type: 'shape',
      left: 392,
      top: 266,
      width: 552,
      height: 254,
      rotate: 0,
      viewBox: [200, 160],
      path: 'M 14 0 L 186 0 Q 200 0 200 14 L 200 146 Q 200 160 186 160 L 14 160 Q 0 160 0 146 L 0 14 Q 0 0 14 0 Z',
      fill: '#F1FAF6',
      outline: { color: '#A7DFC7', width: 2, style: 'solid' },
      fixedRatio: false,
    } as PPTElement,
    {
      id: `qisi-reveal-1-steps-${Date.now().toString(36)}`,
      type: 'text',
      left: 412,
      top: 278,
      width: 512,
      height: 158,
      rotate: 0,
      defaultFontName: 'Noto Sans SC',
      defaultColor: '#1E3A34',
      content:
        `<p style="font-size:15px;font-weight:700;color:#1F7A5C;">✅ 规范解析（点击分步揭示）</p>` +
        stepLines,
    } as PPTElement,
    {
      id: `qisi-reveal-2-answer-${Date.now().toString(36)}`,
      type: 'text',
      left: 412,
      top: 444,
      width: 512,
      height: 64,
      rotate: 0,
      defaultFontName: 'Noto Sans SC',
      defaultColor: '#0E7490',
      content: `<p style="font-size:16px;font-weight:700;color:#0E7490;">🎯 参考答案：${escHtml(params.finalAnswer)}</p>`,
    } as PPTElement,
  );

  return {
    id: `slide_ex_${Date.now().toString(36)}`,
    viewportSize: 1000,
    viewportRatio: 0.5625,
    theme: {
      backgroundColor: bg,
      themeColors: ['#0E7490', '#F48C56', '#57B887'],
      fontColor: '#243447',
      fontName: 'Noto Sans SC',
    },
    background: { type: 'solid', color: bg },
    elements,
  };
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return withRequestOwner(req, async ({ ownerId }, responseHeaders) => {
    try {
      const { id: stageId } = await context.params;
      const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
      const rl = checkRateLimit(`slide-rescue:${ownerId}:${ip}`, 45, 60 * 60 * 1000);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: `单页急救操作过于频繁，请 ${rl.retryAfterSeconds} 秒后再试。` },
          { status: 429, headers: responseHeaders },
        );
      }

      const body = (await req.json()) as {
        mode?: RescueMode;
        slideTitle?: string;
        currentSlide?: Slide;
        blueprintId?: SlideBlueprintId;
        questionText?: string;
        imageDataUrl?: string;
        attachOriginalImage?: boolean;
        gradeLevel?: string;
        subject?: string;
      };

      const mode = body.mode;
      if (
        mode !== 'redraw' &&
        mode !== 'shorten' &&
        mode !== 'relayout' &&
        mode !== 'insert_question'
      ) {
        return NextResponse.json(
          { error: '不支持的急救模式。' },
          { status: 400, headers: responseHeaders },
        );
      }

      // ── Mode 4: Anytime Insert Question Slide (Photo / Ctrl+V / Text -> OCR -> Exercise Slide) ──
      if (mode === 'insert_question') {
        let rawQuestion = String(body.questionText ?? '').trim();
        const imgUrl = String(body.imageDataUrl ?? '').trim();
        if (imgUrl.startsWith('data:image/')) {
          const ocrText = await extractImageContentWithArkVision({
            dataUrl: imgUrl,
            intent: 'must_teach_question',
            fileName: 'exercise-photo',
          });
          rawQuestion = [rawQuestion, ocrText].filter(Boolean).join('\n\n');
        }
        if (!rawQuestion) {
          return NextResponse.json(
            { error: '请上传/粘贴题目截图，或输入要插入的例题内容。' },
            { status: 400, headers: responseHeaders },
          );
        }

        const parsed = await callArkJson(
          `你是资深的 K12 学科命题与教学专家。请将老师提供的随堂例题整理成适合 16:9 教学 PPT 展示的精炼典例精讲结构。
必须严格返回纯 JSON（不要 markdown 代码块），包含字段：
{
  "title": "本页短标题（12字以内）",
  "stem": "忠实还原原题干与关键数字/公式（不超过150字，保留原题精确条件）",
  "hint": "2条启发式思路点拨（不超过70字，不直接剧透最终答案）",
  "steps": ["步骤1（简洁清晰）", "步骤2", "步骤3"],
  "finalAnswer": "简明准确的最终答案",
  "teacherScript": "供老师上课参考的逐字讲解提词（80-140字）"
}`,
          `学段：${body.gradeLevel || 'K12'}，学科：${body.subject || '综合'}\n\n老师提供的例题原始内容：\n${rawQuestion}`,
        );

        const title = String(parsed.title || '随堂典例精讲').trim();
        const stem = String(parsed.stem || rawQuestion).trim();
        const hint = String(parsed.hint || '先圈出已知量与所求目标，再寻找核心关系式。').trim();
        const steps = Array.isArray(parsed.steps)
          ? parsed.steps.map((s) => String(s).trim()).filter(Boolean)
          : ['梳理已知条件', '代入核心关系式求解'];
        const finalAnswer = String(parsed.finalAnswer || '见上方解析').trim();
        const teacherScript = String(parsed.teacherScript || '').trim();

        const slide = buildDeterministicExerciseSlide({
          title,
          stem,
          hint,
          steps,
          finalAnswer,
          attachImageDataUrl: body.attachOriginalImage ? imgUrl : undefined,
          canvasBg:
            body.currentSlide?.background?.type === 'solid'
              ? body.currentSlide.background.color
              : '#FFFBF2',
        });

        void recordTelemetryEvent(ownerId, 'slide_question_inserted', {
          stageId,
          hasImage: Boolean(imgUrl),
        });
        return NextResponse.json({ title, slide, teacherScript }, { status: 200, headers: responseHeaders });
      }

      // ── Modes 1-3: Single-Slide Quick Rescue (redraw / shorten / relayout) ──
      const currentSlide = body.currentSlide;
      if (!currentSlide || !Array.isArray(currentSlide.elements)) {
        return NextResponse.json(
          { error: '缺少当前幻灯片数据，无法执行单页急救。' },
          { status: 400, headers: responseHeaders },
        );
      }

      // Lift large image payloads (data:image/...) out of prompt JSON so tokens stay tiny & fast
      const preservedImages = new Map<string, PPTElement>();
      const compactElements = currentSlide.elements.map((el, idx) => {
        if (el.type === 'image' && typeof el.src === 'string' && el.src.startsWith('data:')) {
          const placeholderId = `img_keep_${idx}`;
          preservedImages.set(placeholderId, el);
          return { ...el, src: placeholderId };
        }
        return el;
      });

      const targetBlueprint =
        body.blueprintId
          ? K12_SLIDE_BLUEPRINTS.find((b) => b.id === body.blueprintId)
          : pickNextBlueprint(body.slideTitle);

      const modeInstruction =
        mode === 'shorten'
          ? '【✂️ 精简字数急救】保留所有核心知识点、公式和图片占位符，将每张卡片的文字压缩 35%–45% 为短句要点，增大字号与留白（留白≥38%），彻底消除拥挤与溢出！'
          : mode === 'relayout'
            ? `【📐 换一套黄金版式】保持教学内容与图片占位符不变，整体重构为「${targetBlueprint?.name}」版式：${targetBlueprint?.layoutGuide}`
            : '【✨ 重画本页】基于原页教学主题与图片占位符，以更高级的卡片层级、柔和配色、精准对齐与充足留白重新设计整页排版，消除任何重叠、贴边或杂乱问题。';

      const result = await callArkJson(
        `你是顶尖 K12 课件视觉设计师。画布严格为 1000 × 562.5，安全区 left∈[50,950], top∈[45,515]。
${K12_BLUEPRINT_PROMPT_BLOCK}

输出要求：
- 只返回纯 JSON 对象：{"background":{"type":"solid","color":"#..."},"elements":[...]}
- 必须保留原页中所有 src 为 img_keep_* 的图片元素（可调整其 left/top/width/height 适配新布局，但绝不删掉或改动 src）。
- text 元素的 content 必须使用 <p style="font-size:...px;color:#...;">...</p>，禁止裸换行。
- 所有数学/理化公式必须双反斜杠转义（如 \\\\frac{2t}{1+t^2}、\\\\theta、\\\\times），独立大公式用 type:"latex"，行内公式用 $...$ 或 <span data-inline-math="...">。`,
        `页面标题：${body.slideTitle || '当前页'}\n操作指令：${modeInstruction}\n\n当前页 JSON：\n${JSON.stringify({
          background: currentSlide.background,
          elements: compactElements,
        })}`,
      );

      const rawElements = Array.isArray(result.elements)
        ? (result.elements as PPTElement[])
        : currentSlide.elements;

      // Restore preserved data-URI images cleanly
      const restored = rawElements.map((el) => {
        if (el.type === 'image' && typeof el.src === 'string' && preservedImages.has(el.src)) {
          const orig = preservedImages.get(el.src)!;
          return { ...orig, left: el.left, top: el.top, width: el.width, height: el.height };
        }
        return el;
      });

      const sanitized = sanitizeSlideElements(
        restored as unknown as Parameters<typeof sanitizeSlideElements>[0],
      );
      const latexProcessed = processLatexElements(sanitized);
      const nextSlide: Slide = {
        ...currentSlide,
        background:
          result.background && typeof result.background === 'object'
            ? (result.background as Slide['background'])
            : currentSlide.background,
        elements: latexProcessed as unknown as PPTElement[],
      };

      void recordTelemetryEvent(ownerId, 'slide_rescued', {
        stageId,
        mode,
        blueprint: targetBlueprint?.id,
      });

      return NextResponse.json(
        {
          slide: nextSlide,
          blueprintName: mode === 'relayout' ? targetBlueprint?.name : undefined,
        },
        { status: 200, headers: responseHeaders },
      );
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : '单页急救失败，请重试。' },
        { status: 500, headers: responseHeaders },
      );
    }
  });
}
