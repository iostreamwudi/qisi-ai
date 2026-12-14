/**
 * Qisi AI v3.0 — Award-Winning K12 Semantic Slide Compiler (学科网 / 希沃获奖公开课引擎).
 *
 * Architecture:
 *   Instead of asking an LLM to hand-write 800 lines of raw (x, y, width, height, SVG path)
 *   coordinates — which produces repetitive "boxes-inside-boxes", broken geometry, and
 *   JSON truncation — the LLM outputs a compact, pedagogically-rich `AwardSlideSpec`
 *   choosing from 11 distinct K12 classroom templates.
 *
 *   This deterministic compiler then lays out every element with pixel-exact golden ratios,
 *   age-adaptive visual skins (Elementary / Middle / High School), native editable text &
 *   KaTeX/OMML formulas, rich contextual illustrations (Seedream 5.0 Flash or zero-latency
 *   multi-layered SVG scenes), deterministic STEM/Map widgets, and real `qisi-reveal-1..N`
 *   click-to-reveal animation IDs for classroom presentation & PPTX export.
 */

import type { PPTElement, PPTImageElement, PPTLatexElement, PPTShapeElement, PPTTextElement } from '@openmaic/dsl';
import type { GeneratedSlideData } from './pipeline-types.js';
import {
  buildRoundedRectGeometry,
  resolveThemeForGrade,
  type SlideVisualTheme,
  type SlideVisualThemeId,
} from './slide-visual-themes.js';
import {
  pickSceneIllustrationId,
  renderSceneIllustrationDataUrl,
  type SceneIllustrationId,
} from './qisi-scene-illustrations.js';
import {
  resolveQisiWidgetSpec,
  type QisiWidgetKind,
} from './qisi-svg-widgets.js';
import { cleanStandaloneLatex, repairCorruptedLatex } from './latex-sanitizer.js';

export type AwardTemplateId =
  | 'hero_cover'
  | 'scenario_hook'
  | 'step_blackboard'
  | 'concept_deconstruct'
  | 'misconception_clinic'
  | 'worked_example_reveal'
  | 'diagram_deep_dive'
  | 'experiment_inquiry'
  | 'poetry_reading'
  | 'comparison_matrix'
  | 'summary_mindmap';

export type GradeBand = 'elementary' | 'middle' | 'high';

export interface AwardWidgetInput {
  kind: QisiWidgetKind | string;
  params?: Record<string, unknown>;
}

export interface AwardSlideSpec {
  mode: 'award_template';
  template: AwardTemplateId;
  gradeBand?: GradeBand;
  themeId?: SlideVisualThemeId;
  pageBadge?: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  textbookBadge?: string;
  /** Optional rich visual prompt (text-free) for Seedream 5.0 Flash artwork */
  imagePrompt?: string;
  /** Fallback / offline scene illustration id */
  sceneIllustration?: SceneIllustrationId | string;
  /** Optional deterministic STEM/Map SVG widget */
  widget?: AwardWidgetInput;
  /** Template-specific semantic payload */
  heroPills?: string[];
  imageCaption?: string;
  observations?: string[];
  drivingQuestion?: string;
  hintReveal?: string;
  /** step_blackboard */
  bannerText?: string;
  bannerFormula?: string;
  steps?: Array<{
    badge?: string;
    content: string;
    formula?: string;
    callout?: string;
  }>;
  footerMantra?: string;
  /** concept_deconstruct */
  definitionTitle?: string;
  definitionBody?: string;
  definitionFormula?: string;
  cards?: Array<{
    badge?: string;
    title: string;
    body: string;
    formula?: string;
    tag?: string;
  }>;
  /** misconception_clinic */
  problemPrompt?: string;
  wrongTitle?: string;
  wrongBody?: string;
  wrongReason?: string;
  rightTitle?: string;
  rightBody?: string;
  rightFormula?: string;
  rightKeyPoint?: string;
  /** worked_example_reveal */
  problemBadge?: string;
  problemText?: string;
  readingCues?: string;
  thinkingStep?: string;
  solutionStep?: string;
  solutionFormula?: string;
  conclusionStep?: string;
  /** diagram_deep_dive */
  insights?: Array<{
    title: string;
    body: string;
  }>;
  /** experiment_inquiry */
  hypothesis?: string;
  variables?: string;
  conclusionTitle?: string;
  conclusionBody?: string;
  /** poetry_reading */
  authorContext?: string;
  classicLines?: string[];
  appreciationPoints?: string[];
  /** comparison_matrix */
  columns?: [string, string, string];
  rows?: Array<{
    label: string;
    middle: string;
    right: string;
  }>;
  /** summary_mindmap */
  knowledgeNodes?: Array<{
    title: string;
    points: string;
  }>;
  mantraTitle?: string;
  mantraLines?: string[];
  homeworkBasic?: string;
  homeworkChallenge?: string;
  remark?: string;
}

export interface CompileAwardSlideOptions {
  /** Resolved AI-generated image URL/data-URL (e.g. from Seedream 5.0 Flash) */
  resolvedImageSrc?: string | null;
  /** Fallback grade/subject hint from outline or course metadata */
  gradeHint?: string;
  /** Preferred visual theme override */
  preferredThemeId?: SlideVisualThemeId;
  /** 1-based page order for corner badge */
  pageOrder?: number;
}

const VALID_TEMPLATES = new Set<string>([
  'hero_cover',
  'scenario_hook',
  'step_blackboard',
  'concept_deconstruct',
  'misconception_clinic',
  'worked_example_reveal',
  'diagram_deep_dive',
  'experiment_inquiry',
  'poetry_reading',
  'comparison_matrix',
  'summary_mindmap',
]);

export function isAwardSlideSpec(raw: unknown): raw is AwardSlideSpec {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.template !== 'string' || !VALID_TEMPLATES.has(obj.template)) {
    return false;
  }
  if (obj.mode === 'award_template') return true;
  // Also accept when the model omitted `mode` but supplied `template` + `title` without `elements`
  return typeof obj.title === 'string' && !Array.isArray(obj.elements);
}

// ── Text & Math Formatting Helpers ──

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(text: string): string {
  return escapeHtml(text).replace(/'/g, '&#39;');
}

function cleanText(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return repairCorruptedLatex(value).trim();
}

function cleanList(value: unknown, maxLen = 5): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => cleanText(item))
    .filter(Boolean)
    .slice(0, maxLen);
}

/**
 * Converts clean teacher-authored markdown/math prose into safe inline HTML:
 *  - `$...$` / `\(...\)` → `<span data-inline-math="...">...</span>`
 *  - `**...**` → `<strong style="color:...">...</strong>`
 *  - `\n` → `<br/>`
 */
function formatInlineRichText(raw: string, strongColor?: string): string {
  const repaired = repairCorruptedLatex(raw || '').trim();
  if (!repaired) return '';

  // Temporarily protect inline math segments before HTML escaping
  const mathTokens: string[] = [];
  const withPlaceholders = repaired.replace(
    /(?<!\\)\$([^\n$]+?)(?<!\\)\$|\\\(([^\n]+?)\\\)/g,
    (full, dollarInner: string | undefined, parenInner: string | undefined) => {
      const inner = (dollarInner ?? parenInner ?? '').trim();
      if (!inner) return full;
      // Skip currency like "$50"
      if (dollarInner !== undefined && /^\d+(?:[.,]\d+)?(?:\s*(?:元|块|美元|万|亿|%))?$/.test(inner)) {
        return full;
      }
      const cleaned = cleanStandaloneLatex(inner);
      const token = `@@MATH_${mathTokens.length}@@`;
      mathTokens.push(`<span data-inline-math="${escapeAttr(cleaned)}">${escapeHtml(cleaned)}</span>`);
      return token;
    },
  );

  let html = escapeHtml(withPlaceholders);
  const strongStyle = strongColor ? ` style="color:${strongColor};font-weight:700;"` : ' style="font-weight:700;"';
  html = html.replace(/\*\*([^*]+)\*\*/g, `<strong${strongStyle}>$1</strong>`);
  html = html.replace(/\n/g, '<br/>');

  mathTokens.forEach((rendered, idx) => {
    html = html.replace(`@@MATH_${idx}@@`, rendered);
  });

  return html;
}

function wrapParagraph(
  htmlBody: string,
  opts: {
    fontSize: number;
    color: string;
    fontFamily: string;
    bold?: boolean;
    align?: 'left' | 'center' | 'right';
    lineHeight?: number;
  },
): string {
  const alignStyle = opts.align ? `text-align:${opts.align};` : '';
  const weightStyle = opts.bold ? 'font-weight:700;' : 'font-weight:400;';
  const lh = opts.lineHeight ?? 1.48;
  return `<p style="margin:0;${alignStyle}font-family:'${opts.fontFamily}','Noto Sans SC',sans-serif;font-size:${opts.fontSize}px;line-height:${lh};${weightStyle}color:${opts.color};">${htmlBody}</p>`;
}

// ── Primitive Element Builders ──

interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

function makeShape(
  rect: BoxRect,
  opts: {
    id?: string;
    fill: string;
    radius?: number;
    strokeColor?: string;
    strokeWidth?: number;
    shadow?: string;
    text?: {
      html: string;
      align?: 'top' | 'middle' | 'bottom';
      defaultColor?: string;
      defaultFontName?: string;
    };
  },
): PPTShapeElement {
  const r = opts.radius ?? 14;
  const geom = buildRoundedRectGeometry(rect.width, rect.height, r);
  const el: PPTShapeElement = {
    type: 'shape',
    id: opts.id || '',
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    rotate: 0,
    viewBox: geom.viewBox,
    path: geom.path,
    fill: opts.fill,
    fixedRatio: false,
  };
  if (opts.strokeColor && (opts.strokeWidth ?? 1) > 0) {
    el.outline = {
      color: opts.strokeColor,
      width: opts.strokeWidth ?? 1,
      style: 'solid',
    };
  }
  if (opts.shadow) {
    el.shadow = { h: 0, v: 4, blur: 14, color: opts.shadow };
  }
  if (opts.text) {
    el.text = {
      content: opts.text.html,
      defaultFontName: opts.text.defaultFontName || 'Noto Sans SC',
      defaultColor: opts.text.defaultColor || '#2C3A47',
      align: opts.text.align || 'middle',
    };
  }
  return el;
}

function makeText(
  rect: BoxRect,
  html: string,
  opts: {
    id?: string;
    color: string;
    fontName: string;
    lineHeight?: number;
    vertical?: boolean;
  },
): PPTTextElement {
  return {
    type: 'text',
    id: opts.id || '',
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    rotate: 0,
    content: html,
    defaultFontName: opts.fontName,
    defaultColor: opts.color,
    lineHeight: opts.lineHeight ?? 1.45,
  };
}

function makeLatex(
  rect: BoxRect,
  latexRaw: string,
  opts: {
    id?: string;
    color: string;
    align?: 'left' | 'center' | 'right';
  },
): PPTLatexElement {
  return {
    type: 'latex',
    id: opts.id || '',
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    rotate: 0,
    latex: cleanStandaloneLatex(latexRaw),
    html: '',
    color: opts.color,
    align: opts.align || 'center',
    fixedRatio: true,
  };
}

function makeImage(
  rect: BoxRect,
  src: string,
  opts?: {
    id?: string;
    alt?: string;
    radius?: number;
    shadow?: string;
    fixedRatio?: boolean;
  },
): PPTImageElement {
  const el: PPTImageElement = {
    type: 'image',
    id: opts?.id || '',
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    rotate: 0,
    src,
    fixedRatio: opts?.fixedRatio ?? true,
    radius: opts?.radius ?? 14,
  };
  if (opts?.alt) {
    (el as PPTImageElement & { alt?: string }).alt = opts.alt;
  }
  if (opts?.shadow) {
    el.shadow = { h: 0, v: 6, blur: 18, color: opts.shadow };
  }
  return el;
}

function makePill(
  rect: BoxRect,
  label: string,
  opts: {
    id?: string;
    fill: string;
    textColor: string;
    borderColor?: string;
    fontSize?: number;
    fontFamily: string;
    bold?: boolean;
  },
): PPTShapeElement {
  const html = wrapParagraph(formatInlineRichText(label), {
    fontSize: opts.fontSize ?? 13,
    color: opts.textColor,
    fontFamily: opts.fontFamily,
    bold: opts.bold ?? true,
    align: 'center',
    lineHeight: 1.2,
  });
  return makeShape(rect, {
    id: opts.id,
    fill: opts.fill,
    radius: Math.round(rect.height / 2),
    strokeColor: opts.borderColor,
    strokeWidth: opts.borderColor ? 1.5 : 0,
    text: {
      html,
      align: 'middle',
      defaultColor: opts.textColor,
      defaultFontName: opts.fontFamily,
    },
  });
}

function makeCircleBadge(
  cx: number,
  cy: number,
  diameter: number,
  label: string,
  fill: string,
  fontFamily: string,
  id?: string,
): PPTShapeElement {
  const html = wrapParagraph(escapeHtml(label), {
    fontSize: diameter >= 32 ? 15 : 13,
    color: '#FFFFFF',
    fontFamily,
    bold: true,
    align: 'center',
    lineHeight: 1.1,
  });
  return makeShape(
    { left: cx, top: cy, width: diameter, height: diameter },
    {
      id,
      fill,
      radius: Math.round(diameter / 2),
      text: {
        html,
        align: 'middle',
        defaultColor: '#FFFFFF',
        defaultFontName: fontFamily,
      },
    },
  );
}

// ── Skin Resolution ──

interface ResolvedSkin {
  gradeBand: GradeBand;
  theme: SlideVisualTheme;
  cardRadius: number;
  titleSize: number;
  cardTitleSize: number;
  bodySize: number;
  blackboardBg: string;
  blackboardBorder: string;
  isHigh: boolean;
}

function resolveSkin(spec: AwardSlideSpec, options: CompileAwardSlideOptions): ResolvedSkin {
  const hintText = [
    spec.gradeBand || '',
    spec.textbookBadge || '',
    spec.eyebrow || '',
    spec.title || '',
    options.gradeHint || '',
  ].join(' ');

  let gradeBand: GradeBand = spec.gradeBand ?? 'middle';
  if (!spec.gradeBand) {
    if (/high|高一|高二|高三|高中|高考|选修|必修|竞赛/.test(hintText)) {
      gradeBand = 'high';
    } else if (/elementary|一年级|二年级|三年级|四年级|五年级|六年级|小学|绘本|启蒙/.test(hintText)) {
      gradeBand = 'elementary';
    } else {
      gradeBand = 'middle';
    }
  }

  const preferred = options.preferredThemeId || spec.themeId;
  const fallbackThemeId: SlideVisualThemeId =
    gradeBand === 'high'
      ? 'soft-refined'
      : gradeBand === 'elementary'
        ? /四年级|五年级|六年级/.test(hintText)
          ? 'sunny-storybook'
          : 'cream-playful'
        : 'mint-journal';

  const theme = resolveThemeForGrade(hintText, preferred || fallbackThemeId);
  const isHigh = gradeBand === 'high' || theme.id === 'soft-refined';

  return {
    gradeBand,
    theme,
    cardRadius: isHigh ? 10 : gradeBand === 'elementary' ? 18 : 14,
    titleSize: gradeBand === 'elementary' ? 32 : isHigh ? 28 : 30,
    cardTitleSize: gradeBand === 'elementary' ? 19 : isHigh ? 16 : 17,
    bodySize: gradeBand === 'elementary' ? 16 : isHigh ? 14 : 15,
    blackboardBg: isHigh ? '#1E2C3B' : '#1E4639',
    blackboardBorder: isHigh ? '#9EAFC0' : '#C99658',
    isHigh,
  };
}

// ── Shared Editorial Header & Visual Frame ──

function pushEditorialHeader(
  elements: PPTElement[],
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  pageOrder?: number,
): void {
  const { theme, isHigh } = skin;
  const pageNum =
    cleanText(spec.pageBadge) ||
    (pageOrder ? String(pageOrder).padStart(2, '0') : '');

  // Left vertical accent bar
  elements.push(
    makeShape(
      { left: 52, top: 34, width: isHigh ? 5 : 7, height: 48 },
      { fill: theme.primary, radius: 4 },
    ),
  );

  // Eyebrow badge (compact, crisp)
  const eyebrow = cleanText(spec.eyebrow || spec.textbookBadge);
  if (eyebrow) {
    const pillW = Math.min(270, Math.max(96, eyebrow.length * 13 + 28));
    elements.push(
      makePill(
        { left: 68, top: 30, width: pillW, height: 22 },
        eyebrow,
        {
          fill: theme.cardTints[0],
          textColor: theme.primary,
          borderColor: theme.borderColor,
          fontSize: 11,
          fontFamily: theme.bodyFont,
        },
      ),
    );
  }

  // Main Slide Title
  const titleTop = eyebrow ? 55 : 38;
  elements.push(
    makeText(
      { left: 68, top: titleTop, width: 790, height: 40 },
      wrapParagraph(formatInlineRichText(cleanText(spec.title)), {
        fontSize: skin.titleSize,
        color: theme.titleColor,
        fontFamily: theme.titleFont,
        bold: true,
        lineHeight: 1.2,
      }),
      { color: theme.titleColor, fontName: theme.titleFont, lineHeight: 1.2 },
    ),
  );

  // Corner page badge
  if (pageNum) {
    elements.push(
      makeText(
        { left: 882, top: 34, width: 68, height: 38 },
        wrapParagraph(escapeHtml(pageNum), {
          fontSize: 26,
          color: theme.borderColor,
          fontFamily: theme.titleFont,
          bold: true,
          align: 'right',
          lineHeight: 1.1,
        }),
        { color: theme.borderColor, fontName: theme.titleFont, lineHeight: 1.1 },
      ),
    );
  }
}

function resolveVisualAsset(
  spec: AwardSlideSpec,
  options: CompileAwardSlideOptions,
  preferWidget = false,
): { src: string; alt?: string; isWidget: boolean } {
  const buildWidget = (): { src: string; alt: string; isWidget: true } | null => {
    if (!spec.widget?.kind) return null;
    const normalizedKind = String(spec.widget.kind).replace(/^widget:/i, '').trim();
    if (!normalizedKind) return null;
    try {
      const resolved = resolveQisiWidgetSpec(`widget:${normalizedKind}`, {
        kind: normalizedKind,
        params: spec.widget.params,
      });
      if (!resolved) return null;
      return {
        src: resolved.src,
        alt: resolved.alt,
        isWidget: true,
      };
    } catch {
      return null;
    }
  };

  if (preferWidget) {
    const w = buildWidget();
    if (w) return w;
  }

  if (options.resolvedImageSrc) {
    return {
      src: options.resolvedImageSrc,
      alt: cleanText(spec.imageCaption || spec.title),
      isWidget: false,
    };
  }

  if (!preferWidget) {
    const w = buildWidget();
    if (w) return w;
  }

  const sceneId = pickSceneIllustrationId(
    `${spec.sceneIllustration || ''} ${spec.title} ${spec.subtitle || ''} ${spec.imagePrompt || ''}`,
  );
  return {
    src: renderSceneIllustrationDataUrl(sceneId),
    alt: cleanText(spec.imageCaption || spec.title),
    isWidget: false,
  };
}

function pushTopAccentedCard(
  elements: PPTElement[],
  rect: BoxRect,
  skin: ResolvedSkin,
  opts: {
    id?: string;
    accentColor: string;
    fill?: string;
    borderColor?: string;
    badge?: string;
    title: string;
    body: string;
    formula?: string;
    footerTag?: string;
  },
): void {
  const { theme, cardRadius, isHigh } = skin;
  const fill = opts.fill || theme.cardBg;
  const border = opts.borderColor || theme.borderColor;

  // Card surface
  elements.push(
    makeShape(rect, {
      id: opts.id,
      fill,
      radius: cardRadius,
      strokeColor: border,
      strokeWidth: 1.2,
      shadow: theme.shadowColor,
    }),
  );

  // Top or Left thin accent stripe (High school prefers crisp left bar, Elem/Mid top ribbon)
  if (isHigh) {
    elements.push(
      makeShape(
        { left: rect.left, top: rect.top + 10, width: 4, height: Math.max(24, rect.height - 20) },
        { id: opts.id, fill: opts.accentColor, radius: 2 },
      ),
    );
  } else {
    elements.push(
      makeShape(
        { left: rect.left + 12, top: rect.top, width: Math.max(40, rect.width - 24), height: 5 },
        { id: opts.id, fill: opts.accentColor, radius: 3 },
      ),
    );
  }

  const padX = isHigh ? 20 : 18;
  let cursorY = rect.top + (isHigh ? 14 : 16);

  // Header row with optional circular badge
  if (opts.badge) {
    elements.push(
      makeCircleBadge(
        rect.left + padX,
        cursorY,
        28,
        opts.badge.slice(0, 2),
        opts.accentColor,
        theme.titleFont,
        opts.id,
      ),
    );
    elements.push(
      makeText(
        {
          left: rect.left + padX + 36,
          top: cursorY + 2,
          width: rect.width - padX * 2 - 36,
          height: 28,
        },
        wrapParagraph(formatInlineRichText(opts.title, opts.accentColor), {
          fontSize: skin.cardTitleSize,
          color: theme.titleColor,
          fontFamily: theme.titleFont,
          bold: true,
          lineHeight: 1.25,
        }),
        { id: opts.id, color: theme.titleColor, fontName: theme.titleFont, lineHeight: 1.25 },
      ),
    );
    cursorY += 36;
  } else {
    elements.push(
      makeText(
        {
          left: rect.left + padX,
          top: cursorY,
          width: rect.width - padX * 2,
          height: 28,
        },
        wrapParagraph(formatInlineRichText(opts.title, opts.accentColor), {
          fontSize: skin.cardTitleSize,
          color: opts.accentColor,
          fontFamily: theme.titleFont,
          bold: true,
          lineHeight: 1.25,
        }),
        { id: opts.id, color: opts.accentColor, fontName: theme.titleFont, lineHeight: 1.25 },
      ),
    );
    cursorY += 32;
  }

  const footerReserve = opts.footerTag ? 34 : 12;
  const formulaReserve = opts.formula ? 44 : 0;
  const bodyHeight = Math.max(36, rect.top + rect.height - cursorY - footerReserve - formulaReserve);

  if (opts.body) {
    elements.push(
      makeText(
        {
          left: rect.left + padX,
          top: cursorY,
          width: rect.width - padX * 2,
          height: bodyHeight,
        },
        wrapParagraph(formatInlineRichText(opts.body, opts.accentColor), {
          fontSize: skin.bodySize,
          color: theme.bodyColor,
          fontFamily: theme.bodyFont,
          lineHeight: 1.5,
        }),
        { id: opts.id, color: theme.bodyColor, fontName: theme.bodyFont, lineHeight: 1.5 },
      ),
    );
    cursorY += bodyHeight + 4;
  }

  if (opts.formula) {
    elements.push(
      makeLatex(
        {
          left: rect.left + padX,
          top: Math.min(cursorY, rect.top + rect.height - footerReserve - 40),
          width: rect.width - padX * 2,
          height: 36,
        },
        opts.formula,
        { id: opts.id, color: theme.titleColor, align: 'center' },
      ),
    );
  }

  if (opts.footerTag) {
    elements.push(
      makePill(
        {
          left: rect.left + padX,
          top: rect.top + rect.height - 32,
          width: rect.width - padX * 2,
          height: 22,
        },
        opts.footerTag,
        {
          id: opts.id,
          fill: theme.cardTints[0],
          textColor: theme.mutedColor,
          fontSize: 11,
          fontFamily: theme.bodyFont,
          bold: false,
        },
      ),
    );
  }
}

// ── 11 Template Compilers ──

function compileHeroCover(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme, cardRadius, isHigh } = skin;
  const visual = resolveVisualAsset(spec, options, false);

  // Left badge (textbook version & chapter)
  const badgeText = cleanText(spec.textbookBadge || spec.eyebrow || '新课标精品公开课');
  const badgeW = Math.min(440, Math.max(160, badgeText.length * 14 + 34));
  elements.push(
    makePill(
      { left: 56, top: 64, width: badgeW, height: 32 },
      badgeText,
      {
        fill: theme.cardTints[0],
        textColor: theme.primary,
        borderColor: theme.primary,
        fontSize: 13,
        fontFamily: theme.bodyFont,
      },
    ),
  );

  // Main Hero Title
  elements.push(
    makeText(
      { left: 56, top: 120, width: 495, height: 155 },
      wrapParagraph(formatInlineRichText(cleanText(spec.title)), {
        fontSize: skin.gradeBand === 'elementary' ? 42 : isHigh ? 36 : 38,
        color: theme.titleColor,
        fontFamily: theme.titleFont,
        bold: true,
        lineHeight: 1.24,
      }),
      { color: theme.titleColor, fontName: theme.titleFont, lineHeight: 1.24 },
    ),
  );

  // Warm accent rule
  elements.push(
    makeShape(
      { left: 56, top: 288, width: 112, height: 6 },
      { fill: theme.primary, radius: 3 },
    ),
  );

  // Subtitle / Core Context
  const subtitle = cleanText(spec.subtitle || '情境探究 · 核心建构 · 课堂精练');
  elements.push(
    makeText(
      { left: 56, top: 312, width: 485, height: 86 },
      wrapParagraph(formatInlineRichText(subtitle, theme.primary), {
        fontSize: skin.gradeBand === 'elementary' ? 19 : 17,
        color: theme.bodyColor,
        fontFamily: theme.bodyFont,
        lineHeight: 1.55,
      }),
      { color: theme.bodyColor, fontName: theme.bodyFont, lineHeight: 1.55 },
    ),
  );

  // 3 Learning Arc Pills at bottom-left
  const pills = cleanList(spec.heroPills, 3);
  const effectivePills = pills.length > 0 ? pills : ['情境导入', '核心探究', '随堂实战'];
  const pillColors = [
    { bg: theme.cardTints[0], text: theme.primary, border: theme.primary },
    { bg: theme.cardTints[1], text: theme.secondary, border: theme.secondary },
    { bg: theme.cardTints[2], text: theme.accent, border: theme.accent },
  ];
  const pillW = Math.floor((490 - (effectivePills.length - 1) * 14) / effectivePills.length);
  effectivePills.forEach((pill, i) => {
    const c = pillColors[i % pillColors.length];
    elements.push(
      makePill(
        { left: 56 + i * (pillW + 14), top: 430, width: pillW, height: 42 },
        pill,
        {
          fill: c.bg,
          textColor: c.text,
          borderColor: c.border,
          fontSize: 14,
          fontFamily: theme.titleFont,
        },
      ),
    );
  });

  // Right Hero Illustration Framed Card
  elements.push(
    makeShape(
      { left: 576, top: 58, width: 372, height: 444 },
      {
        fill: theme.cardBg,
        radius: cardRadius + 4,
        strokeColor: theme.borderColor,
        strokeWidth: 1.5,
        shadow: theme.shadowColor,
      },
    ),
  );
  elements.push(
    makeImage(
      { left: 588, top: 70, width: 348, height: 372 },
      visual.src,
      {
        alt: visual.alt,
        radius: cardRadius,
        fixedRatio: visual.isWidget,
      },
    ),
  );
  const caption = cleanText(spec.imageCaption || spec.subtitle?.split('·')[0] || '本课核心情境');
  elements.push(
    makeText(
      { left: 594, top: 454, width: 336, height: 36 },
      wrapParagraph(formatInlineRichText(caption), {
        fontSize: 13,
        color: theme.mutedColor,
        fontFamily: theme.bodyFont,
        align: 'center',
        lineHeight: 1.3,
      }),
      { color: theme.mutedColor, fontName: theme.bodyFont, lineHeight: 1.3 },
    ),
  );

  return elements;
}

function compileScenarioHook(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme, cardRadius } = skin;
  pushEditorialHeader(elements, spec, skin, options.pageOrder);

  const visual = resolveVisualAsset(spec, options, false);

  // Left 45%: Big contextual scene illustration card
  elements.push(
    makeShape(
      { left: 52, top: 108, width: 434, height: 404 },
      {
        fill: theme.cardBg,
        radius: cardRadius,
        strokeColor: theme.borderColor,
        strokeWidth: 1.2,
        shadow: theme.shadowColor,
      },
    ),
  );
  elements.push(
    makeImage(
      { left: 64, top: 120, width: 410, height: 326 },
      visual.src,
      { alt: visual.alt, radius: Math.max(8, cardRadius - 4), fixedRatio: visual.isWidget },
    ),
  );
  const caption = cleanText(spec.imageCaption || '仔细观察图中的数学与生活信息');
  elements.push(
    makePill(
      { left: 68, top: 460, width: 402, height: 38 },
      caption,
      {
        fill: theme.cardTints[0],
        textColor: theme.titleColor,
        borderColor: theme.borderColor,
        fontSize: 13,
        fontFamily: theme.bodyFont,
        bold: true,
      },
    ),
  );

  // Right Top: Observations Card
  const obsList = cleanList(spec.observations, 4);
  const obsBody =
    obsList.length > 0
      ? obsList.map((o, i) => `${i + 1}. ${o}`).join('\n')
      : cleanText(spec.subtitle || '找出图中给出的已知条件与关键数量关系。');

  pushTopAccentedCard(elements, { left: 506, top: 108, width: 442, height: 168 }, skin, {
    accentColor: theme.secondary,
    badge: '看',
    title: '情境信息与发现',
    body: obsBody,
  });

  // Right Middle: Driving Question Card
  const question = cleanText(spec.drivingQuestion || '想一想：用什么方法能把这个问题算得又快又准？');
  pushTopAccentedCard(elements, { left: 506, top: 290, width: 442, height: 124 }, skin, {
    accentColor: theme.primary,
    fill: theme.cardTints[0],
    badge: '问',
    title: '核心探究问题',
    body: question,
  });

  // Right Bottom: Click-to-Reveal Hint / Answer
  const hint = cleanText(spec.hintReveal || '提示：先圈出已知量，再明确题目要求解的目标量。');
  pushTopAccentedCard(elements, { left: 506, top: 428, width: 442, height: 84 }, skin, {
    id: 'qisi-reveal-1',
    accentColor: theme.accent,
    fill: theme.cardTints[2],
    title: '🎯 思路点拨（点击揭示）',
    body: hint,
  });

  return elements;
}

function compileStepBlackboard(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme, cardRadius } = skin;
  pushEditorialHeader(elements, spec, skin, options.pageOrder);

  // Top Problem / Topic Banner
  elements.push(
    makeShape(
      { left: 52, top: 104, width: 896, height: 60 },
      {
        fill: theme.cardTints[0],
        radius: cardRadius,
        strokeColor: theme.borderColor,
        strokeWidth: 1.2,
      },
    ),
  );
  const bannerText = cleanText(spec.bannerText || spec.subtitle || spec.title);
  if (spec.bannerFormula) {
    elements.push(
      makeText(
        { left: 72, top: 116, width: 420, height: 36 },
        wrapParagraph(formatInlineRichText(bannerText, theme.primary), {
          fontSize: 16,
          color: theme.titleColor,
          fontFamily: theme.titleFont,
          bold: true,
          lineHeight: 1.3,
        }),
        { color: theme.titleColor, fontName: theme.titleFont, lineHeight: 1.3 },
      ),
    );
    elements.push(
      makeLatex(
        { left: 505, top: 112, width: 425, height: 42 },
        spec.bannerFormula,
        { color: theme.primary, align: 'right' },
      ),
    );
  } else {
    elements.push(
      makeText(
        { left: 72, top: 116, width: 856, height: 36 },
        wrapParagraph(formatInlineRichText(bannerText, theme.primary), {
          fontSize: 17,
          color: theme.titleColor,
          fontFamily: theme.titleFont,
          bold: true,
          lineHeight: 1.3,
        }),
        { color: theme.titleColor, fontName: theme.titleFont, lineHeight: 1.3 },
      ),
    );
  }

  // Main Classroom Blackboard Surface
  const hasFooter = Boolean(cleanText(spec.footerMantra));
  const boardTop = 176;
  const boardH = hasFooter ? 286 : 336;
  elements.push(
    makeShape(
      { left: 52, top: boardTop, width: 896, height: boardH },
      {
        fill: skin.blackboardBg,
        radius: cardRadius,
        strokeColor: skin.blackboardBorder,
        strokeWidth: 4,
        shadow: 'rgba(15, 23, 42, 0.22)',
      },
    ),
  );

  // Steps inside Blackboard (Step 1 visible, Steps 2..4 click-reveal!)
  const rawSteps = Array.isArray(spec.steps) && spec.steps.length > 0
    ? spec.steps.slice(0, 4)
    : [
        { badge: '①', content: '审题找准运算层级与已知条件', callout: '先看括号与符号' },
        { badge: '②', content: '按法则逐步规范演算并保持等号对齐', callout: '每步只做一次化简' },
        { badge: '③', content: '代入原式逆向验算得出最终结果', callout: '写清单位与答语' },
      ];

  const rowGap = 10;
  const innerPadY = 18;
  const rowH = Math.floor((boardH - innerPadY * 2 - rowGap * (rawSteps.length - 1)) / rawSteps.length);

  rawSteps.forEach((step, idx) => {
    const rowY = boardTop + innerPadY + idx * (rowH + rowGap);
    const revealId = idx > 0 ? `qisi-reveal-${idx}` : undefined;
    const badgeLabel = cleanText(step.badge) || String(idx + 1);

    // Subtle chalk row plate
    elements.push(
      makeShape(
        { left: 74, top: rowY, width: 852, height: rowH },
        {
          id: revealId,
          fill: idx % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.09)',
          radius: 10,
        },
      ),
    );

    // Step circle badge
    elements.push(
      makeCircleBadge(
        88,
        rowY + Math.max(4, Math.floor((rowH - 30) / 2)),
        30,
        badgeLabel.slice(0, 2),
        idx === 0 ? '#F4A261' : idx === 1 ? '#57B887' : '#5BA8DF',
        theme.titleFont,
        revealId,
      ),
    );

    const hasCallout = Boolean(cleanText(step.callout));
    const contentW = hasCallout ? 500 : 770;
    const contentText = cleanText(step.content);

    if (step.formula) {
      elements.push(
        makeText(
          { left: 132, top: rowY + 6, width: contentW, height: Math.max(22, Math.floor(rowH * 0.42)) },
          wrapParagraph(formatInlineRichText(contentText, '#FFD166'), {
            fontSize: Math.max(13, skin.bodySize - 1),
            color: '#E2EFEA',
            fontFamily: theme.bodyFont,
            lineHeight: 1.25,
          }),
          { id: revealId, color: '#E2EFEA', fontName: theme.bodyFont, lineHeight: 1.25 },
        ),
      );
      elements.push(
        makeLatex(
          {
            left: 132,
            top: rowY + Math.floor(rowH * 0.44),
            width: contentW,
            height: Math.max(28, Math.floor(rowH * 0.52)),
          },
          step.formula,
          { id: revealId, color: '#FFFDF5', align: 'left' },
        ),
      );
    } else {
      elements.push(
        makeText(
          { left: 132, top: rowY + Math.max(6, Math.floor((rowH - 36) / 2)), width: contentW, height: rowH - 12 },
          wrapParagraph(formatInlineRichText(contentText, '#FFD166'), {
            fontSize: skin.gradeBand === 'elementary' ? 19 : 17,
            color: '#FFFDF5',
            fontFamily: theme.bodyFont,
            bold: true,
            lineHeight: 1.38,
          }),
          { id: revealId, color: '#FFFDF5', fontName: theme.bodyFont, lineHeight: 1.38 },
        ),
      );
    }

    if (hasCallout) {
      elements.push(
        makePill(
          {
            left: 646,
            top: rowY + Math.max(6, Math.floor((rowH - 36) / 2)),
            width: 266,
            height: Math.min(40, rowH - 12),
          },
          `👈 ${cleanText(step.callout)}`,
          {
            id: revealId,
            fill: '#FEF3C7',
            textColor: '#92400E',
            borderColor: '#F59E0B',
            fontSize: 13,
            fontFamily: theme.bodyFont,
          },
        ),
      );
    }
  });

  if (hasFooter) {
    elements.push(
      makePill(
        { left: 52, top: 476, width: 896, height: 42 },
        `✨ 板书口诀：${cleanText(spec.footerMantra)}`,
        {
          fill: theme.cardTints[2],
          textColor: theme.titleColor,
          borderColor: theme.accent,
          fontSize: 15,
          fontFamily: theme.titleFont,
        },
      ),
    );
  }

  return elements;
}

function compileConceptDeconstruct(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme, cardRadius } = skin;
  pushEditorialHeader(elements, spec, skin, options.pageOrder);

  // Top Core Definition Card
  elements.push(
    makeShape(
      { left: 52, top: 104, width: 896, height: 84 },
      {
        fill: theme.cardTints[0],
        radius: cardRadius,
        strokeColor: theme.borderColor,
        strokeWidth: 1.2,
      },
    ),
  );
  elements.push(
    makeShape(
      { left: 52, top: 114, width: 6, height: 64 },
      { fill: theme.primary, radius: 3 },
    ),
  );

  const defTitle = cleanText(spec.definitionTitle || '核心概念定义');
  const defBody = cleanText(spec.definitionBody || spec.subtitle || '准确理解概念的本质属性与适用范围。');
  const defTextW = spec.definitionFormula ? 550 : 845;
  elements.push(
    makeText(
      { left: 74, top: 114, width: defTextW, height: 66 },
      wrapParagraph(
        `<strong style="color:${theme.primary};">${escapeHtml(defTitle)}：</strong>${formatInlineRichText(defBody, theme.primary)}`,
        {
          fontSize: skin.bodySize + 1,
          color: theme.titleColor,
          fontFamily: theme.bodyFont,
          lineHeight: 1.45,
        },
      ),
      { color: theme.titleColor, fontName: theme.bodyFont, lineHeight: 1.45 },
    ),
  );

  if (spec.definitionFormula) {
    elements.push(
      makeLatex(
        { left: 640, top: 120, width: 290, height: 50 },
        spec.definitionFormula,
        { color: theme.primary, align: 'center' },
      ),
    );
  }

  // Middle 3 Cards
  const cards = Array.isArray(spec.cards) && spec.cards.length > 0
    ? spec.cards.slice(0, 3)
    : [
        { badge: '01', title: '本质含义', body: '结合具体实例理解核心定义，不死记硬背。' },
        { badge: '02', title: '关键特征', body: '抓准成立条件、符号记法与边界限制。' },
        { badge: '03', title: '典型应用', body: '能迁移到真实课本例题与生活问题中。' },
      ];

  const accents = [theme.primary, theme.secondary, theme.accent];
  const gap = 22;
  const cardW = Math.floor((896 - gap * (cards.length - 1)) / cards.length);
  const hasFooter = Boolean(cleanText(spec.footerMantra));
  const cardH = hasFooter ? 248 : 300;

  cards.forEach((card, i) => {
    pushTopAccentedCard(
      elements,
      { left: 52 + i * (cardW + gap), top: 204, width: cardW, height: cardH },
      skin,
      {
        accentColor: accents[i % accents.length],
        badge: cleanText(card.badge) || `0${i + 1}`,
        title: cleanText(card.title),
        body: cleanText(card.body),
        formula: card.formula,
        footerTag: cleanText(card.tag),
      },
    );
  });

  if (hasFooter) {
    elements.push(
      makePill(
        { left: 52, top: 468, width: 896, height: 46 },
        `💡 一句话记住：${cleanText(spec.footerMantra)}`,
        {
          fill: theme.cardTints[1],
          textColor: theme.titleColor,
          borderColor: theme.secondary,
          fontSize: 15,
          fontFamily: theme.titleFont,
        },
      ),
    );
  }

  return elements;
}

function compileMisconceptionClinic(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme, cardRadius } = skin;
  pushEditorialHeader(elements, spec, skin, options.pageOrder);

  let topY = 106;
  const prob = cleanText(spec.problemPrompt);
  if (prob) {
    elements.push(
      makeShape(
        { left: 52, top: 102, width: 896, height: 54 },
        {
          fill: theme.cardBg,
          radius: cardRadius,
          strokeColor: theme.borderColor,
          strokeWidth: 1.2,
        },
      ),
    );
    elements.push(
      makeText(
        { left: 72, top: 114, width: 856, height: 34 },
        wrapParagraph(
          `<strong style="color:${theme.primary};">🩺 诊断原题：</strong>${formatInlineRichText(prob, theme.primary)}`,
          {
            fontSize: skin.bodySize + 1,
            color: theme.titleColor,
            fontFamily: theme.bodyFont,
            lineHeight: 1.35,
          },
        ),
        { color: theme.titleColor, fontName: theme.bodyFont, lineHeight: 1.35 },
      ),
    );
    topY = 168;
  }

  const cardH = 454 - topY;

  // Left Red Card: Typical Wrong Solution
  const wrongBody = [
    cleanText(spec.wrongBody || '直接跳过关键条件或弄反运算优先级，导致结果出错。'),
    spec.wrongReason ? `\n**错因诊断：**${cleanText(spec.wrongReason)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  pushTopAccentedCard(elements, { left: 52, top: topY, width: 434, height: cardH }, skin, {
    accentColor: '#DC2626',
    fill: '#FFF5F5',
    borderColor: '#FECACA',
    badge: '错',
    title: cleanText(spec.wrongTitle || '❌ 典型错解（高频踩坑）'),
    body: wrongBody,
  });

  // Right Green Card: Standard Correct Solution (Click Reveal!)
  const rightBody = [
    cleanText(spec.rightBody || '先检查前提条件与符号规范，再按标准步骤逐项演算并验算。'),
    spec.rightKeyPoint ? `\n**避坑要点：**${cleanText(spec.rightKeyPoint)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  pushTopAccentedCard(elements, { left: 514, top: topY, width: 434, height: cardH }, skin, {
    id: 'qisi-reveal-1',
    accentColor: '#16A34A',
    fill: '#F0FDF4',
    borderColor: '#BBF7D0',
    badge: '正',
    title: cleanText(spec.rightTitle || '✅ 规范正解（点击揭示）'),
    body: rightBody,
    formula: spec.rightFormula,
  });

  // Bottom Pitfall Mantra Ribbon
  const mantra = cleanText(spec.footerMantra || '先审条件再列式，易错步骤多停一秒做检验！');
  elements.push(
    makePill(
      { left: 52, top: 468, width: 896, height: 46 },
      `⚡ 避坑口诀：${mantra}`,
      {
        fill: '#FEF3C7',
        textColor: '#92400E',
        borderColor: '#F59E0B',
        fontSize: 15,
        fontFamily: theme.titleFont,
      },
    ),
  );

  return elements;
}

function compileWorkedExampleReveal(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme, cardRadius } = skin;
  pushEditorialHeader(elements, spec, skin, options.pageOrder);

  const hasSideVisual = Boolean(spec.widget?.kind || options.resolvedImageSrc || spec.sceneIllustration);

  // Left Column (x=52..468): Verbatim Problem + optional Diagram/Illustration
  const probH = hasSideVisual ? 206 : 406;
  const probBody = [
    cleanText(spec.problemText || spec.subtitle || '根据课本例题条件，写出完整的分析与解答过程。'),
    spec.readingCues ? `\n\n**🔎 审题关键：**${cleanText(spec.readingCues)}` : '',
  ].join('');

  pushTopAccentedCard(elements, { left: 52, top: 106, width: 416, height: probH }, skin, {
    accentColor: theme.primary,
    badge: '例',
    title: cleanText(spec.problemBadge || '课本典例'),
    body: probBody,
  });

  if (hasSideVisual) {
    const visual = resolveVisualAsset(spec, options, true);
    elements.push(
      makeShape(
        { left: 52, top: 324, width: 416, height: 188 },
        {
          fill: theme.cardBg,
          radius: cardRadius,
          strokeColor: theme.borderColor,
          strokeWidth: 1.2,
          shadow: theme.shadowColor,
        },
      ),
    );
    elements.push(
      makeImage(
        { left: 62, top: 332, width: 396, height: 172 },
        visual.src,
        { alt: visual.alt, radius: Math.max(8, cardRadius - 4), fixedRatio: visual.isWidget },
      ),
    );
  }

  // Right Column (x=488..948): 3 Progressive Click-Reveal Cards
  pushTopAccentedCard(elements, { left: 488, top: 106, width: 460, height: 112 }, skin, {
    id: 'qisi-reveal-1',
    accentColor: theme.secondary,
    fill: theme.cardTints[1],
    badge: '1',
    title: '思路切入（点击揭示）',
    body: cleanText(spec.thinkingStep || '找出已知量与未知量的桥梁，确定解题主路径。'),
  });

  pushTopAccentedCard(elements, { left: 488, top: 230, width: 460, height: 162 }, skin, {
    id: 'qisi-reveal-2',
    accentColor: theme.accent,
    fill: theme.cardBg,
    badge: '2',
    title: '规范解答（点击揭示）',
    body: cleanText(spec.solutionStep || '按标准书写格式逐步代入计算，保持等式严谨。'),
    formula: spec.solutionFormula,
  });

  pushTopAccentedCard(elements, { left: 488, top: 404, width: 460, height: 108 }, skin, {
    id: 'qisi-reveal-3',
    accentColor: theme.warning,
    fill: theme.cardTints[0],
    badge: '3',
    title: '检验与变式思考（点击揭示）',
    body: cleanText(spec.conclusionStep || '代入结果检验是否符合实际情境，思考条件变化后的解法。'),
  });

  return elements;
}

function compileDiagramDeepDive(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme, cardRadius } = skin;
  pushEditorialHeader(elements, spec, skin, options.pageOrder);

  const visual = resolveVisualAsset(spec, options, true);
  const hasFooter = Boolean(cleanText(spec.footerMantra));
  const mainH = hasFooter ? 344 : 404;

  // Left 50%: Framed SVG Widget or Illustration
  elements.push(
    makeShape(
      { left: 52, top: 106, width: 468, height: mainH },
      {
        fill: theme.cardBg,
        radius: cardRadius,
        strokeColor: theme.borderColor,
        strokeWidth: 1.2,
        shadow: theme.shadowColor,
      },
    ),
  );
  elements.push(
    makeImage(
      { left: 64, top: 118, width: 444, height: mainH - 24 },
      visual.src,
      { alt: visual.alt, radius: Math.max(8, cardRadius - 4), fixedRatio: visual.isWidget },
    ),
  );

  // Right 43%: 3 Stacked Breakdown Cards
  const insights = Array.isArray(spec.insights) && spec.insights.length > 0
    ? spec.insights.slice(0, 3)
    : [
        { title: '图形关键结构', body: '先定位坐标轴、参考点与核心几何/物理要素。' },
        { title: '数量对应关系', body: '将图形变化翻译成准确的数学式或规律表达。' },
        { title: '结论迁移应用', body: '利用数形结合思想快速预判极值与边界情况。' },
      ];

  const accents = [theme.primary, theme.secondary, theme.accent];
  const gap = 14;
  const itemH = Math.floor((mainH - gap * (insights.length - 1)) / insights.length);

  insights.forEach((item, i) => {
    pushTopAccentedCard(
      elements,
      { left: 540, top: 106 + i * (itemH + gap), width: 408, height: itemH },
      skin,
      {
        id: i > 0 ? `qisi-reveal-${i}` : undefined,
        accentColor: accents[i % accents.length],
        badge: String(i + 1),
        title: cleanText(item.title),
        body: cleanText(item.body),
      },
    );
  });

  if (hasFooter) {
    elements.push(
      makePill(
        { left: 52, top: 466, width: 896, height: 46 },
        `📐 核心规律：${cleanText(spec.footerMantra)}`,
        {
          fill: theme.cardTints[1],
          textColor: theme.titleColor,
          borderColor: theme.secondary,
          fontSize: 15,
          fontFamily: theme.titleFont,
        },
      ),
    );
  }

  return elements;
}

function compileExperimentInquiry(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme } = skin;
  pushEditorialHeader(elements, spec, skin, options.pageOrder);

  // Top Row: Hypothesis & Control Variables
  pushTopAccentedCard(elements, { left: 52, top: 104, width: 438, height: 74 }, skin, {
    accentColor: theme.primary,
    fill: theme.cardTints[0],
    title: '❓ 提出猜想',
    body: cleanText(spec.hypothesis || '结合生活经验提出可检验的科学猜想。'),
  });
  pushTopAccentedCard(elements, { left: 510, top: 104, width: 438, height: 74 }, skin, {
    accentColor: theme.secondary,
    fill: theme.cardTints[1],
    title: '⚙️ 控制变量与器材',
    body: cleanText(spec.variables || '明确自变量、因变量及需要保持不变的控制变量。'),
  });

  // Middle Row: 3 Experiment Step Cards
  const cards = Array.isArray(spec.cards) && spec.cards.length > 0
    ? spec.cards.slice(0, 3)
    : [
        { badge: '1', title: '搭建装置', body: '按课本图示组装器材，检查零刻度线与气密性。' },
        { badge: '2', title: '对比操作', body: '每次只改变一个变量，记录清晰可观测的现象。' },
        { badge: '3', title: '收集证据', body: '多组重复实验避免偶然性，整理数据寻找规律。' },
      ];

  const gap = 22;
  const cardW = Math.floor((896 - gap * (cards.length - 1)) / cards.length);
  const accents = [theme.secondary, theme.accent, theme.primary];
  cards.forEach((card, i) => {
    pushTopAccentedCard(
      elements,
      { left: 52 + i * (cardW + gap), top: 192, width: cardW, height: 184 },
      skin,
      {
        accentColor: accents[i % accents.length],
        badge: cleanText(card.badge) || String(i + 1),
        title: cleanText(card.title),
        body: cleanText(card.body),
        footerTag: cleanText(card.tag),
      },
    );
  });

  // Bottom Row: Experiment Conclusion (Click Reveal!)
  pushTopAccentedCard(elements, { left: 52, top: 390, width: 896, height: 124 }, skin, {
    id: 'qisi-reveal-1',
    accentColor: '#16A34A',
    fill: '#F0FDF4',
    borderColor: '#BBF7D0',
    badge: '结',
    title: cleanText(spec.conclusionTitle || '🔬 实验现象与科学结论（点击揭示）'),
    body: cleanText(spec.conclusionBody || spec.footerMantra || '分析对比各组实验现象，得出严谨的定量或定性结论。'),
  });

  return elements;
}

function compilePoetryReading(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme, cardRadius } = skin;
  pushEditorialHeader(elements, spec, skin, options.pageOrder);

  const visual = resolveVisualAsset(
    { ...spec, sceneIllustration: spec.sceneIllustration || 'ink_landscape' },
    options,
    false,
  );

  // Left 41%: Atmospheric Illustration + Author Context Card
  elements.push(
    makeShape(
      { left: 52, top: 106, width: 382, height: 256 },
      {
        fill: theme.cardBg,
        radius: cardRadius,
        strokeColor: theme.borderColor,
        strokeWidth: 1.2,
        shadow: theme.shadowColor,
      },
    ),
  );
  elements.push(
    makeImage(
      { left: 62, top: 116, width: 362, height: 236 },
      visual.src,
      { alt: visual.alt, radius: Math.max(8, cardRadius - 4), fixedRatio: visual.isWidget },
    ),
  );

  pushTopAccentedCard(elements, { left: 52, top: 376, width: 382, height: 138 }, skin, {
    accentColor: '#A83B2C',
    fill: '#FFFBF5',
    borderColor: '#EBD7C3',
    title: '📜 作者与背景',
    body: cleanText(spec.authorContext || spec.subtitle || '知人论世，结合时代与创作背景体会文本意境。'),
  });

  // Right 52%: Xuan-Paper Classic Text Block + Appreciation Card (Click Reveal!)
  elements.push(
    makeShape(
      { left: 454, top: 106, width: 494, height: 214 },
      {
        fill: '#FFFDF7',
        radius: cardRadius,
        strokeColor: '#E8D8C3',
        strokeWidth: 1.5,
        shadow: theme.shadowColor,
      },
    ),
  );
  elements.push(
    makeShape(
      { left: 454, top: 120, width: 5, height: 186 },
      { fill: '#A83B2C', radius: 3 },
    ),
  );

  const lines = cleanList(spec.classicLines, 6);
  const classicHtml = (lines.length > 0 ? lines : [cleanText(spec.subtitle || '精读经典原句，把握停顿与重音。')])
    .map((line) => formatInlineRichText(line, '#A83B2C'))
    .join('<br/>');

  elements.push(
    makeText(
      { left: 478, top: 124, width: 452, height: 180 },
      wrapParagraph(classicHtml, {
        fontSize: skin.gradeBand === 'elementary' ? 21 : 19,
        color: '#2F251E',
        fontFamily: 'LXGW WenKai',
        lineHeight: 1.68,
      }),
      { color: '#2F251E', fontName: 'LXGW WenKai', lineHeight: 1.68 },
    ),
  );

  const points = cleanList(spec.appreciationPoints, 4);
  const appBody =
    points.length > 0
      ? points.map((p, i) => `${i + 1}. ${p}`).join('\n')
      : cleanText(spec.footerMantra || '品读关键词语与修辞手法，感悟作者的情感起伏。');

  pushTopAccentedCard(elements, { left: 454, top: 334, width: 494, height: 180 }, skin, {
    id: 'qisi-reveal-1',
    accentColor: theme.secondary,
    fill: theme.cardTints[1],
    badge: '赏',
    title: '炼字赏析与体悟（点击揭示）',
    body: appBody,
  });

  return elements;
}

function compileComparisonMatrix(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme, cardRadius } = skin;
  pushEditorialHeader(elements, spec, skin, options.pageOrder);

  const cols: [string, string, string] = spec.columns ?? ['类别 / 维度', '典型示例 / 表达', '核心规律与注意点'];

  // Compact Column Header Strip
  elements.push(
    makePill(
      { left: 52, top: 102, width: 176, height: 32 },
      cols[0],
      { fill: theme.primary, textColor: '#FFFFFF', fontSize: 13, fontFamily: theme.titleFont },
    ),
  );
  elements.push(
    makePill(
      { left: 242, top: 102, width: 334, height: 32 },
      cols[1],
      { fill: theme.secondary, textColor: '#FFFFFF', fontSize: 13, fontFamily: theme.titleFont },
    ),
  );
  elements.push(
    makePill(
      { left: 590, top: 102, width: 358, height: 32 },
      cols[2],
      { fill: theme.accent, textColor: '#FFFFFF', fontSize: 13, fontFamily: theme.titleFont },
    ),
  );

  const rows = Array.isArray(spec.rows) && spec.rows.length > 0
    ? spec.rows.slice(0, 4)
    : [
        { label: '情况一', middle: '同级运算（只有加减或乘除）', right: '按从左往右的顺序依次计算' },
        { label: '情况二', middle: '异级混合运算', right: '先算乘除，后算加减' },
        { label: '情况三', middle: '含有小括号与中括号', right: '先算小括号里面，再算中括号里面' },
      ];

  const hasFooter = Boolean(cleanText(spec.footerMantra));
  const areaTop = 146;
  const areaBottom = hasFooter ? 454 : 512;
  const gap = 12;
  const rowH = Math.floor((areaBottom - areaTop - gap * (rows.length - 1)) / rows.length);
  const pillColors = [theme.primary, theme.secondary, theme.accent, theme.warning];

  rows.forEach((row, idx) => {
    const y = areaTop + idx * (rowH + gap);
    const revealId = idx >= 2 ? `qisi-reveal-${idx - 1}` : undefined;
    const accent = pillColors[idx % pillColors.length];

    // Left Label Pill
    elements.push(
      makeShape(
        { left: 52, top: y, width: 176, height: rowH },
        {
          id: revealId,
          fill: theme.cardTints[idx % 3],
          radius: cardRadius,
          strokeColor: accent,
          strokeWidth: 1.5,
          text: {
            html: wrapParagraph(formatInlineRichText(cleanText(row.label)), {
              fontSize: skin.cardTitleSize - 1,
              color: accent,
              fontFamily: theme.titleFont,
              bold: true,
              align: 'center',
              lineHeight: 1.3,
            }),
            align: 'middle',
            defaultColor: accent,
            defaultFontName: theme.titleFont,
          },
        },
      ),
    );

    // Middle Card
    elements.push(
      makeShape(
        { left: 242, top: y, width: 334, height: rowH },
        {
          id: revealId,
          fill: theme.cardBg,
          radius: cardRadius,
          strokeColor: theme.borderColor,
          strokeWidth: 1.2,
          shadow: theme.shadowColor,
          text: {
            html: wrapParagraph(formatInlineRichText(cleanText(row.middle), accent), {
              fontSize: skin.bodySize,
              color: theme.titleColor,
              fontFamily: theme.bodyFont,
              lineHeight: 1.4,
            }),
            align: 'middle',
            defaultColor: theme.titleColor,
            defaultFontName: theme.bodyFont,
          },
        },
      ),
    );

    // Right Insight Card
    elements.push(
      makeShape(
        { left: 590, top: y, width: 358, height: rowH },
        {
          id: revealId,
          fill: theme.cardBg,
          radius: cardRadius,
          strokeColor: theme.borderColor,
          strokeWidth: 1.2,
          shadow: theme.shadowColor,
          text: {
            html: wrapParagraph(formatInlineRichText(cleanText(row.right), accent), {
              fontSize: skin.bodySize,
              color: theme.bodyColor,
              fontFamily: theme.bodyFont,
              lineHeight: 1.4,
            }),
            align: 'middle',
            defaultColor: theme.bodyColor,
            defaultFontName: theme.bodyFont,
          },
        },
      ),
    );
  });

  if (hasFooter) {
    elements.push(
      makePill(
        { left: 52, top: 468, width: 896, height: 46 },
        `🔑 对比发现：${cleanText(spec.footerMantra)}`,
        {
          fill: theme.cardTints[0],
          textColor: theme.titleColor,
          borderColor: theme.primary,
          fontSize: 15,
          fontFamily: theme.titleFont,
        },
      ),
    );
  }

  return elements;
}

function compileSummaryMindmap(
  spec: AwardSlideSpec,
  skin: ResolvedSkin,
  options: CompileAwardSlideOptions,
): PPTElement[] {
  const elements: PPTElement[] = [];
  const { theme } = skin;
  pushEditorialHeader(elements, spec, skin, options.pageOrder);

  const nodes = Array.isArray(spec.knowledgeNodes) && spec.knowledgeNodes.length > 0
    ? spec.knowledgeNodes.slice(0, 4)
    : [
        { title: '核心概念', points: '建立清晰的课本定义与适用边界' },
        { title: '方法步骤', points: '规范列式、分步演算与逆向验算' },
        { title: '易错防线', points: '盯紧符号、单位与隐含限定条件' },
        { title: '迁移应用', points: '用本课模型解决生活中的实际问题' },
      ];

  // Left 57% (x=52..594, y=104..382): Clean 2x2 or 3-row Knowledge Map
  const accents = [theme.primary, theme.secondary, theme.accent, theme.warning];
  if (nodes.length <= 3) {
    const gap = 12;
    const h = Math.floor((278 - gap * (nodes.length - 1)) / nodes.length);
    nodes.forEach((node, i) => {
      pushTopAccentedCard(
        elements,
        { left: 52, top: 104 + i * (h + gap), width: 542, height: h },
        skin,
        {
          accentColor: accents[i % accents.length],
          badge: String(i + 1),
          title: cleanText(node.title),
          body: cleanText(node.points),
        },
      );
    });
  } else {
    const w = 264;
    const h = 132;
    const gapX = 14;
    const gapY = 14;
    nodes.forEach((node, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      pushTopAccentedCard(
        elements,
        { left: 52 + col * (w + gapX), top: 104 + row * (h + gapY), width: w, height: h },
        skin,
        {
          accentColor: accents[i % accents.length],
          badge: String(i + 1),
          title: cleanText(node.title),
          body: cleanText(node.points),
        },
      );
    });
  }

  // Right 36% (x=614..948, y=104..382): Golden Memory Mantra Card
  const mantraLines = cleanList(spec.mantraLines, 6);
  const mantraBody =
    mantraLines.length > 0
      ? mantraLines.map((l) => `✦ ${l}`).join('\n')
      : cleanText(spec.footerMantra || '审题圈关键，法则记心间；\n步步写规范，检验保满分！');

  pushTopAccentedCard(elements, { left: 614, top: 104, width: 334, height: 278 }, skin, {
    accentColor: theme.warning,
    fill: '#FFFBEB',
    borderColor: '#FDE68A',
    badge: '诀',
    title: cleanText(spec.mantraTitle || '🌟 本课记忆口诀'),
    body: mantraBody,
  });

  // Bottom 2-Tier Layered Homework Strip
  pushTopAccentedCard(elements, { left: 52, top: 398, width: 436, height: 116 }, skin, {
    accentColor: theme.secondary,
    fill: theme.cardTints[1],
    title: '📘 基础必做（巩固达标）',
    body: cleanText(spec.homeworkBasic || '完成课本本节“做一做”与练习册基础巩固题，规范写出每一步过程。'),
  });

  pushTopAccentedCard(elements, { left: 512, top: 398, width: 436, height: 116 }, skin, {
    accentColor: theme.primary,
    fill: theme.cardTints[0],
    title: '🚀 拓展挑战（思维进阶）',
    body: cleanText(spec.homeworkChallenge || '寻找一个生活中的同类问题自编 1 道题，并给出两种不同思路解答。'),
  });

  return elements;
}

/**
 * Compiles a semantic `AwardSlideSpec` into a 100% standard `GeneratedSlideData`
 * with pixel-exact golden ratios, zero overlapping cards, native editable PPTX elements,
 * age-adaptive styling, and click-reveal animations.
 */
export function compileAwardSlideSpec(
  spec: AwardSlideSpec,
  options: CompileAwardSlideOptions = {},
): GeneratedSlideData {
  const skin = resolveSkin(spec, options);

  let elements: PPTElement[];
  switch (spec.template) {
    case 'hero_cover':
      elements = compileHeroCover(spec, skin, options);
      break;
    case 'scenario_hook':
      elements = compileScenarioHook(spec, skin, options);
      break;
    case 'step_blackboard':
      elements = compileStepBlackboard(spec, skin, options);
      break;
    case 'concept_deconstruct':
      elements = compileConceptDeconstruct(spec, skin, options);
      break;
    case 'misconception_clinic':
      elements = compileMisconceptionClinic(spec, skin, options);
      break;
    case 'worked_example_reveal':
      elements = compileWorkedExampleReveal(spec, skin, options);
      break;
    case 'diagram_deep_dive':
      elements = compileDiagramDeepDive(spec, skin, options);
      break;
    case 'experiment_inquiry':
      elements = compileExperimentInquiry(spec, skin, options);
      break;
    case 'poetry_reading':
      elements = compilePoetryReading(spec, skin, options);
      break;
    case 'comparison_matrix':
      elements = compileComparisonMatrix(spec, skin, options);
      break;
    case 'summary_mindmap':
      elements = compileSummaryMindmap(spec, skin, options);
      break;
    default:
      elements = compileConceptDeconstruct(spec, skin, options);
      break;
  }

  return {
    background: {
      type: 'solid',
      color: skin.theme.canvasBg,
    },
    elements: elements as unknown as GeneratedSlideData['elements'],
    remark: cleanText(spec.remark || spec.subtitle || spec.title),
  };
}

/**
 * Semantic prompt block injected into `generateSlideContent` so the LLM outputs
 * ultra-clean, zero-coordinate Award-Winning K12 Slide Specs instead of error-prone raw boxes.
 */
export const AWARD_SLIDE_TEMPLATES_PROMPT = `

## 🏆 Qisi AI v3.0 学科网 / 希沃获奖公开课「语义版式编译器」模式（首选输出规范）
为了彻底消除“方框套方框、排版拥挤、JSON 截断、公式乱码”，**请优先输出紧凑的语义化 JSON（\`"mode": "award_template"\`）**！你无需手算 \`left/top/width/height/SVG path\`，系统内置的获奖公开课排版引擎会自动将其编译为 **100% 零重叠、小/初/高分龄美感、支持点击分步揭示动画、PPTX 全文字与公式原生可编辑** 的精品课件页！

### 1. 可选 11 套获奖公开课语义模板（整套课件必须多样轮换，严禁连续两页同模板）
1. \`hero_cover\`（封面页）：字段 \`textbookBadge, title, subtitle, heroPills[3], imagePrompt, sceneIllustration, imageCaption\`
2. \`scenario_hook\`（课本生活情境导入页）：字段 \`eyebrow, title, imagePrompt, sceneIllustration, imageCaption, observations[2-3], drivingQuestion, hintReveal\`
3. \`step_blackboard\`（黑板手写分步推导/演算板书页，自动逐行点击揭示）：字段 \`eyebrow, title, bannerText, bannerFormula?, steps[{badge, content, formula?, callout?}](2-4项), footerMantra\`
4. \`concept_deconstruct\`（概念定义 + 三维度拆解页）：字段 \`eyebrow, title, definitionTitle, definitionBody, definitionFormula?, cards[{badge, title, body, formula?, tag?}](3项), footerMantra\`
5. \`misconception_clinic\`（红绿对比·典型错解门诊页，正解自动点击揭示）：字段 \`eyebrow, title, problemPrompt?, wrongTitle, wrongBody, wrongReason, rightTitle, rightBody, rightFormula?, rightKeyPoint, footerMantra\`
6. \`worked_example_reveal\`（左课本原题 + 右三步点击揭示典例精讲页）：字段 \`eyebrow, title, problemBadge, problemText, readingCues, widget?, sceneIllustration?, thinkingStep, solutionStep, solutionFormula?, conclusionStep\`
7. \`diagram_deep_dive\`（左高清矢量教具/地图 + 右三步图解剖析页）：字段 \`eyebrow, title, widget: {kind, params}, insights[{title, body}](3项), footerMantra\`
8. \`experiment_inquiry\`（猜想→控制变量→三步实验→现象结论探究页）：字段 \`eyebrow, title, hypothesis, variables, cards[{badge, title, body, tag?}](3项), conclusionTitle, conclusionBody\`
9. \`poetry_reading\`（语文/文史古诗文与美文赏析页）：字段 \`eyebrow, title, imagePrompt, sceneIllustration, authorContext, classicLines[2-6], appreciationPoints[2-3]\`
10. \`comparison_matrix\`（多维度横向对比法则表）：字段 \`eyebrow, title, columns[3], rows[{label, middle, right}](3-4项), footerMantra\`
11. \`summary_mindmap\`（知识网络总结 + 记忆口诀 + 分层作业页）：字段 \`eyebrow, title, knowledgeNodes[{title, points}](3-4项), mantraTitle, mantraLines[2-4], homeworkBasic, homeworkChallenge\`

### 2. 配图与内置确定性教具规范
- \`gradeBand\`：按真实学段准确填 \`"elementary"\`（小学） / \`"middle"\`（初中） / \`"high"\`（高中）。
- \`sceneIllustration\`（内置零延迟精美无字情景插画库，务必选最贴合的）：\`train_plateau\`（青藏铁路/行程）、\`boating_lake\`（春游租船/水面）、\`storybook_garden\`（果园/分物/低年级数数）、\`science_lab\`（理化实验台/三棱镜）、\`ink_landscape\`（山水诗意/古诗文）、\`geometry_cosmos\`（几何/函数/高中数学）、\`history_scroll\`（历史长卷/人文）、\`earth_explore\`（地球/地理）、\`blackboard_chalk\`（黑板板书）、\`campus_reading\`（校园共读）。
- \`imagePrompt\`（仅在 \`hero_cover / scenario_hook / poetry_reading\` 页填写，供豆包 Seedream 5.0 画专属插画）：用中文或英文写一段 20–40 字的**纯画面无文字描述**（例如：“温暖水彩儿童绘本风，阳光下的青藏高原雪山与驶过高架桥的白色复兴号列车，无任何文字和数字”）。
- \`widget\`（数理化地专用确定性矢量图，零穿模）：支持 \`unit_circle\` / \`coord_plane\` / \`physics_force\` / \`circuit_diagram\` / \`geometry_figure\` / \`number_line\` / \`math_bar_model\` / \`formula_flowchart\` / \`china_map\`（唯一合规含台湾与南海九段线地图）/ \`world_map\`。

### 3. 公式与 JSON 双反斜杠铁律
- 所有独立公式字段（\`bannerFormula / formula / definitionFormula / rightFormula / solutionFormula\`）直接写纯 LaTeX（**不要加 \`$...$\`**），且 JSON 内反斜杠必须双写（如 \`"\\\\frac{2t}{1+t^2}"\`、\`"814 + 1142 = 1956"\`）。
- 普通文字字段内可用 \`**关键词**\` 高亮重点，行内公式用 \`$...$\` 包裹（反斜杠双写，如 \`"$\\\\sin^2\\\\theta + \\\\cos^2\\\\theta = 1$"\`）。
- 输出必须是**纯 JSON 对象**（顶层含 \`"mode": "award_template"\` 与 \`"template"\`），严禁附加多余解释文本！
`;
