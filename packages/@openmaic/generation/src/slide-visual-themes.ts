/**
 * Qisi AI K12 Cute & Storybook Visual Theme System + 36-Sticker Catalog.
 *
 * Single source of truth shared between:
 *  - Deterministic slide post-processor (`slide-layout-sanitizer.ts`)
 *  - Scene generator (`scene-generator.ts`)
 *  - One-click theme restyler (`✨ 主题换肤`) & style picker chips in the web UI
 */
import type { PPTElement, PPTShapeElement, PPTTextElement, SlideBackground } from '@openmaic/dsl';

export type SlideVisualThemeId =
  | 'cream-playful'
  | 'sunny-storybook'
  | 'mint-journal'
  | 'fresh-campus'
  | 'soft-refined';

export type SlideVisualThemePreference = 'auto' | SlideVisualThemeId;

export interface SlideVisualTheme {
  readonly id: SlideVisualThemeId;
  readonly name: string;
  readonly shortName: string;
  readonly audience: string;
  readonly description: string;
  readonly previewSwatches: readonly [string, string, string, string];
  readonly canvasBg: string;
  readonly cardBg: string;
  readonly cardTints: readonly [string, string, string];
  readonly primary: string;
  readonly secondary: string;
  readonly accent: string;
  readonly warning: string;
  readonly titleColor: string;
  readonly bodyColor: string;
  readonly mutedColor: string;
  readonly borderColor: string;
  readonly shadowColor: string;
  readonly titleFont: string;
  readonly bodyFont: string;
  readonly cardRadius: number;
  readonly pillRadius: number;
  readonly enableMascot: boolean;
}

export const SLIDE_VISUAL_THEMES: Record<SlideVisualThemeId, SlideVisualTheme> = {
  'cream-playful': {
    id: 'cream-playful',
    name: '奶油童趣',
    shortName: '奶油童趣',
    audience: '小学 1–3 年级默认',
    description: '奶油米底 + 站酷快乐体 + 霞鹜文楷 + 萌系小思气泡与教具贴纸',
    previewSwatches: ['#FFFBF2', '#F48C56', '#5BA8DF', '#57B887'],
    canvasBg: '#FFFBF2',
    cardBg: '#FFFFFF',
    cardTints: ['#FFF4E3', '#EEF7FF', '#EEFAF2'],
    primary: '#F48C56',
    secondary: '#5BA8DF',
    accent: '#57B887',
    warning: '#F59F45',
    titleColor: '#43322D',
    bodyColor: '#574640',
    mutedColor: '#8B776F',
    borderColor: '#F2DFC8',
    shadowColor: 'rgba(180, 140, 100, 0.14)',
    titleFont: 'ZCOOL KuaiLe',
    bodyFont: 'LXGW WenKai',
    cardRadius: 20,
    pillRadius: 999,
    enableMascot: true,
  },
  'sunny-storybook': {
    id: 'sunny-storybook',
    name: '暖阳绘本',
    shortName: '暖阳绘本',
    audience: '小学 4–6 年级默认',
    description: '暖杏手账底 + 霞鹜文楷标题 + 明快嫩绿暖橙配色',
    previewSwatches: ['#FEF9EF', '#E68A3E', '#4E9F76', '#4E8FD9'],
    canvasBg: '#FEF9EF',
    cardBg: '#FFFFFF',
    cardTints: ['#FFF5DB', '#EAF6EC', '#EFF5FF'],
    primary: '#E68A3E',
    secondary: '#4E9F76',
    accent: '#4E8FD9',
    warning: '#E57A54',
    titleColor: '#3D322C',
    bodyColor: '#4F453E',
    mutedColor: '#7D7168',
    borderColor: '#EDDDC0',
    shadowColor: 'rgba(165, 130, 88, 0.13)',
    titleFont: 'LXGW WenKai',
    bodyFont: 'Noto Sans SC',
    cardRadius: 18,
    pillRadius: 999,
    enableMascot: true,
  },
  'mint-journal': {
    id: 'mint-journal',
    name: '薄荷手账',
    shortName: '薄荷手账',
    audience: '初中默认',
    description: '极浅薄荷底 + 轻盈圆角手账框 + 清新薄荷绿与柔珊瑚点缀',
    previewSwatches: ['#F5FBF8', '#2B9E82', '#4E86D6', '#ED8965'],
    canvasBg: '#F5FBF8',
    cardBg: '#FFFFFF',
    cardTints: ['#E6F7F0', '#EDF4FF', '#FFF5EC'],
    primary: '#2B9E82',
    secondary: '#4E86D6',
    accent: '#ED8965',
    warning: '#E6993E',
    titleColor: '#233A36',
    bodyColor: '#374D49',
    mutedColor: '#677E79',
    borderColor: '#CDE9DD',
    shadowColor: 'rgba(43, 158, 130, 0.11)',
    titleFont: 'LXGW WenKai',
    bodyFont: 'Noto Sans SC',
    cardRadius: 16,
    pillRadius: 999,
    enableMascot: false,
  },
  'fresh-campus': {
    id: 'fresh-campus',
    name: '清新校园',
    shortName: '清新校园',
    audience: '数理实验通用',
    description: '柔和晴空蓝底 + 清澈实验青与暖琥珀高亮，逻辑清晰有亲和力',
    previewSwatches: ['#F5F8FD', '#3B82C4', '#2EA38B', '#EE964B'],
    canvasBg: '#F5F8FD',
    cardBg: '#FFFFFF',
    cardTints: ['#EBF2FF', '#EAF8F4', '#FFF6E8'],
    primary: '#3B82C4',
    secondary: '#2EA38B',
    accent: '#EE964B',
    warning: '#E07A5F',
    titleColor: '#243447',
    bodyColor: '#394B5E',
    mutedColor: '#6C7E91',
    borderColor: '#D3E1F2',
    shadowColor: 'rgba(59, 130, 196, 0.11)',
    titleFont: 'LXGW WenKai',
    bodyFont: 'Noto Sans SC',
    cardRadius: 14,
    pillRadius: 999,
    enableMascot: false,
  },
  'soft-refined': {
    id: 'soft-refined',
    name: '柔和质感',
    shortName: '柔和质感',
    audience: '高中默认',
    description: '温润象牙纸底 + 克制微圆角卡片 + 雾霾蓝与浅暖金，高级不生硬',
    previewSwatches: ['#FAF9F6', '#3D6B8E', '#B5844A', '#4B8A72'],
    canvasBg: '#FAF9F6',
    cardBg: '#FFFFFF',
    cardTints: ['#F2F4F8', '#F7F3EC', '#EEF5F2'],
    primary: '#3D6B8E',
    secondary: '#B5844A',
    accent: '#4B8A72',
    warning: '#C97848',
    titleColor: '#222B35',
    bodyColor: '#3B4652',
    mutedColor: '#6E7B88',
    borderColor: '#E2E5EB',
    shadowColor: 'rgba(34, 43, 53, 0.08)',
    titleFont: 'Noto Sans SC',
    bodyFont: 'Noto Sans SC',
    cardRadius: 12,
    pillRadius: 999,
    enableMascot: false,
  },
};

export const SLIDE_VISUAL_THEME_LIST: readonly SlideVisualTheme[] = [
  SLIDE_VISUAL_THEMES['cream-playful'],
  SLIDE_VISUAL_THEMES['sunny-storybook'],
  SLIDE_VISUAL_THEMES['mint-journal'],
  SLIDE_VISUAL_THEMES['fresh-campus'],
  SLIDE_VISUAL_THEMES['soft-refined'],
];

export function resolveThemeForGrade(
  gradeOrSubjectText?: string | null,
  preferred?: SlideVisualThemePreference | null,
): SlideVisualTheme {
  if (preferred && preferred !== 'auto' && preferred in SLIDE_VISUAL_THEMES) {
    return SLIDE_VISUAL_THEMES[preferred];
  }
  const text = (gradeOrSubjectText || '').trim();
  if (/高一|高二|高三|高中|高考/.test(text)) {
    return SLIDE_VISUAL_THEMES['soft-refined'];
  }
  if (/初一|初二|初三|七年级|八年级|九年级|初中|中考/.test(text)) {
    return SLIDE_VISUAL_THEMES['mint-journal'];
  }
  if (/四年级|五年级|六年级|小学高/.test(text)) {
    return SLIDE_VISUAL_THEMES['sunny-storybook'];
  }
  if (/一年级|二年级|三年级|小学|幼儿|启蒙|看图列式|加减法/.test(text)) {
    return SLIDE_VISUAL_THEMES['cream-playful'];
  }
  return SLIDE_VISUAL_THEMES['mint-journal'];
}

export interface StickerEntry {
  readonly id: string;
  readonly label: string;
  readonly category: 'mascot' | 'math' | 'stem' | 'badge';
  readonly src: string;
}

export const STICKER_CATALOG: readonly StickerEntry[] = [
  // Mascot (4)
  { id: 'xiaosi-think', label: '小思思考', category: 'mascot', src: '/stickers/xiaosi-think.svg' },
  { id: 'xiaosi-tip', label: '小思提醒', category: 'mascot', src: '/stickers/xiaosi-tip.svg' },
  { id: 'xiaosi-cheer', label: '小思鼓励', category: 'mascot', src: '/stickers/xiaosi-cheer.svg' },
  { id: 'xiaosi-star', label: '小思欢呼', category: 'mascot', src: '/stickers/xiaosi-star.svg' },
  // Math manipulatives (14)
  { id: 'pencil', label: '铅笔', category: 'math', src: '/stickers/pencil.svg' },
  { id: 'eraser', label: '橡皮', category: 'math', src: '/stickers/eraser.svg' },
  { id: 'apple', label: '苹果', category: 'math', src: '/stickers/apple.svg' },
  { id: 'orange', label: '橘子', category: 'math', src: '/stickers/orange.svg' },
  { id: 'strawberry', label: '草莓', category: 'math', src: '/stickers/strawberry.svg' },
  { id: 'banana', label: '香蕉', category: 'math', src: '/stickers/banana.svg' },
  { id: 'candy', label: '糖果', category: 'math', src: '/stickers/candy.svg' },
  { id: 'balloon', label: '气球', category: 'math', src: '/stickers/balloon.svg' },
  { id: 'flower', label: '小花', category: 'math', src: '/stickers/flower.svg' },
  { id: 'star', label: '五角星', category: 'math', src: '/stickers/star.svg' },
  { id: 'block', label: '小积木', category: 'math', src: '/stickers/block.svg' },
  { id: 'soccer', label: '小足球', category: 'math', src: '/stickers/soccer.svg' },
  { id: 'duck', label: '小黄鸭', category: 'math', src: '/stickers/duck.svg' },
  { id: 'storybook', label: '故事书', category: 'math', src: '/stickers/storybook.svg' },
  // STEM & language props (10)
  { id: 'magnifier', label: '放大镜', category: 'stem', src: '/stickers/magnifier.svg' },
  { id: 'lightbulb', label: '小灯泡', category: 'stem', src: '/stickers/lightbulb.svg' },
  { id: 'beaker', label: '烧杯', category: 'stem', src: '/stickers/beaker.svg' },
  { id: 'magnet', label: '磁铁', category: 'stem', src: '/stickers/magnet.svg' },
  { id: 'globe', label: '地球仪', category: 'stem', src: '/stickers/globe.svg' },
  { id: 'sun-cloud', label: '太阳云朵', category: 'stem', src: '/stickers/sun-cloud.svg' },
  { id: 'leaf', label: '绿叶', category: 'stem', src: '/stickers/leaf.svg' },
  { id: 'clock', label: '小闹钟', category: 'stem', src: '/stickers/clock.svg' },
  { id: 'ruler', label: '直尺', category: 'stem', src: '/stickers/ruler.svg' },
  { id: 'notebook', label: '手账本', category: 'stem', src: '/stickers/notebook.svg' },
  // Rewards & badges (8)
  { id: 'red-flower', label: '小红花', category: 'badge', src: '/stickers/red-flower.svg' },
  { id: 'trophy', label: '奖杯', category: 'badge', src: '/stickers/trophy.svg' },
  { id: 'crown', label: '小皇冠', category: 'badge', src: '/stickers/crown.svg' },
  { id: 'rocket', label: '小火箭', category: 'badge', src: '/stickers/rocket.svg' },
  { id: 'heart', label: '爱心', category: 'badge', src: '/stickers/heart.svg' },
  { id: 'smile', label: '笑脸', category: 'badge', src: '/stickers/smile.svg' },
  { id: 'check-badge', label: '对勾勋章', category: 'badge', src: '/stickers/check-badge.svg' },
  { id: 'bell', label: '提醒小铃铛', category: 'badge', src: '/stickers/bell.svg' },
];

const STICKER_ID_SET = new Set(STICKER_CATALOG.map((item) => item.id));

const STICKER_ALIASES: Record<string, string> = {
  xiaosi: 'xiaosi-tip',
  owl: 'xiaosi-think',
  mascot: 'xiaosi-cheer',
  '小思': 'xiaosi-tip',
  '小思思考': 'xiaosi-think',
  '小思提醒': 'xiaosi-tip',
  '小思鼓励': 'xiaosi-cheer',
  '小思欢呼': 'xiaosi-star',
  '铅笔': 'pencil',
  '橡皮': 'eraser',
  '橡皮擦': 'eraser',
  '苹果': 'apple',
  '橘子': 'orange',
  '橙子': 'orange',
  '草莓': 'strawberry',
  '香蕉': 'banana',
  '糖果': 'candy',
  '气球': 'balloon',
  '小花': 'flower',
  '花朵': 'flower',
  '星星': 'star',
  '五角星': 'star',
  '积木': 'block',
  '足球': 'soccer',
  '小鸭': 'duck',
  '小黄鸭': 'duck',
  '书本': 'storybook',
  '故事书': 'storybook',
  '书': 'storybook',
  book: 'storybook',
  '放大镜': 'magnifier',
  '灯泡': 'lightbulb',
  '小灯泡': 'lightbulb',
  bulb: 'lightbulb',
  idea: 'lightbulb',
  '烧杯': 'beaker',
  flask: 'beaker',
  '磁铁': 'magnet',
  '地球': 'globe',
  '地球仪': 'globe',
  earth: 'globe',
  '太阳': 'sun-cloud',
  '云朵': 'sun-cloud',
  cloud: 'sun-cloud',
  sun: 'sun-cloud',
  '树叶': 'leaf',
  '绿叶': 'leaf',
  '闹钟': 'clock',
  '时钟': 'clock',
  '尺子': 'ruler',
  '直尺': 'ruler',
  '笔记本': 'notebook',
  '手账本': 'notebook',
  '小红花': 'red-flower',
  '奖杯': 'trophy',
  '皇冠': 'crown',
  '火箭': 'rocket',
  '爱心': 'heart',
  '笑脸': 'smile',
  '对勾': 'check-badge',
  check: 'check-badge',
  '铃铛': 'bell',
  warning: 'bell',
  tip: 'lightbulb',
};

export function isValidStickerId(id: string): boolean {
  return STICKER_ID_SET.has(id);
}

/**
 * Resolves `sticker:<id>`, `sticker://<id>`, or `/stickers/<id>.svg` to a safe
 * verified local `/stickers/<id>.svg` URL, or `null` if the input is a sticker
 * reference with an unknown/hallucinated ID. Returns `undefined` if `src` is not
 * a sticker reference at all (e.g. `img_1`, `gen_img_1`, `https://...`).
 */
export function resolveStickerReference(src: string): string | null | undefined {
  const trimmed = (src || '').trim();
  if (!trimmed) return undefined;

  let rawKey: string | null = null;
  if (/^sticker:\/\//i.test(trimmed)) {
    rawKey = trimmed.replace(/^sticker:\/\//i, '');
  } else if (/^sticker:/i.test(trimmed)) {
    rawKey = trimmed.replace(/^sticker:/i, '');
  } else if (/^\/stickers\//i.test(trimmed)) {
    rawKey = trimmed.replace(/^\/stickers\//i, '').replace(/\.svg$/i, '');
  } else {
    return undefined;
  }

  const normalized = rawKey.trim().toLowerCase().replace(/\.svg$/i, '').replace(/[_\s]+/g, '-');
  if (STICKER_ID_SET.has(normalized)) {
    return `/stickers/${normalized}.svg`;
  }
  const alias = STICKER_ALIASES[normalized] || STICKER_ALIASES[rawKey.trim()];
  if (alias && STICKER_ID_SET.has(alias)) {
    return `/stickers/${alias}.svg`;
  }
  return null;
}

/**
 * Builds a distortion-free rounded rectangle SVG path using the element's true
 * pixel width/height as `viewBox` so corner arcs remain perfectly circular.
 */
export function buildRoundedRectGeometry(
  width: number,
  height: number,
  radius: number,
): { path: string; viewBox: [number, number] } {
  const w = Math.max(4, Math.round(width * 10) / 10);
  const h = Math.max(4, Math.round(height * 10) / 10);
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const rf = Math.round(r * 10) / 10;
  const path = `M ${rf} 0 L ${w - rf} 0 Q ${w} 0 ${w} ${rf} L ${w} ${h - rf} Q ${w} ${h} ${w - rf} ${h} L ${rf} ${h} Q 0 ${h} 0 ${h - rf} L 0 ${rf} Q 0 0 ${rf} 0 Z`;
  return { path, viewBox: [w, h] };
}

/**
 * Checks whether an SVG path represents a plain sharp axis-aligned rectangle
 * (e.g. `M 0 0 L 1 0 L 1 1 L 0 1 Z` or `M 0 0 L 200 0 L 200 100 L 0 100 Z`).
 */
export function isPlainSharpRectanglePath(path: string): boolean {
  if (!path) return false;
  const normalized = path.trim().replace(/,/g, ' ').replace(/\s+/g, ' ');
  // Must NOT contain curves/arcs (Q, C, A, S, T)
  if (/[QCASTqcast]/.test(normalized)) return false;
  // Simple M x y L x y L x y L x y Z (or H/V equivalent) with 4 corners
  return /^M\s*0(?:\.0+)?\s+0(?:\.0+)?\s+(?:L|H|V)\s*[\d.\sLVH]+Z$/i.test(normalized);
}

function hexLuminance(hex: string): number | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return null;
  let raw = m[1];
  if (raw.length === 3) {
    raw = raw
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const r = parseInt(raw.slice(0, 2), 16) / 255;
  const g = parseInt(raw.slice(2, 4), 16) / 255;
  const b = parseInt(raw.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function isNearWhite(hex: string): boolean {
  const lum = hexLuminance(hex);
  return lum !== null && lum >= 0.94;
}

function isVeryLightTint(hex: string): boolean {
  const lum = hexLuminance(hex);
  return lum !== null && lum >= 0.82 && lum < 0.96;
}

function isDarkInk(hex: string): boolean {
  const lum = hexLuminance(hex);
  return lum !== null && lum <= 0.32;
}

function replaceInlineFontAndInk(
  html: string,
  fontFamily: string,
  inkColor: string,
  isTitle: boolean,
): string {
  if (!html) return html;
  let next = html;
  // Replace dark corporate text colors (#1e293b, #0f172a, #111827, #333333, #000000) with warm theme ink
  next = next.replace(
    /color\s*:\s*(#[0-9a-f]{3,6})/gi,
    (full, hex: string) => (isDarkInk(hex) ? `color: ${inkColor}` : full),
  );
  // Harmonize stiff font-family declarations if present
  if (/font-family\s*:/i.test(next)) {
    next = next.replace(/font-family\s*:[^;"']+/gi, `font-family: '${fontFamily}'`);
  } else if (isTitle && /<p\b[^>]*style="/i.test(next)) {
    next = next.replace(/<p\b([^>]*style=")/i, `<p$1font-family: '${fontFamily}'; `);
  }
  return next;
}

function extractMaxFontSizePx(html: string): number {
  let max = 16;
  const re = /font-size\s*:\s*(\d+(?:\.\d+)?)px/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html || '')) !== null) {
    const v = Number(m[1]);
    if (Number.isFinite(v) && v > max) max = v;
  }
  return max;
}

/**
 * One-click restyler (`✨ 主题换肤`): transforms an existing slide's visual
 * styling (canvas background, card corner radius, soft warm shadow, theme
 * accent palette, and title/body typography) while preserving 100% of its
 * teaching content, formulas, stickers, and speaker script.
 */
export function restyleSlideWithTheme(
  slide: {
    background?: SlideBackground;
    elements: PPTElement[];
  },
  themeId: SlideVisualThemeId,
): {
  background: SlideBackground;
  elements: PPTElement[];
} {
  const theme = SLIDE_VISUAL_THEMES[themeId];
  let accentCycle = 0;
  let tintCycle = 0;
  const accentPalette = [theme.primary, theme.secondary, theme.accent, theme.warning];

  const restyledElements = slide.elements.map((el) => {
    if (el.type === 'shape') {
      const shape = { ...el } as PPTShapeElement;
      const isFullCanvasBackdrop = shape.width >= 940 && shape.height >= 510;
      const isThinStrip = shape.height <= 10 || shape.width <= 10;
      const isPill = shape.height >= 24 && shape.height <= 46 && shape.width >= 60;
      const isContentCard = shape.width >= 160 && shape.height >= 72 && !isFullCanvasBackdrop;
      const isSmallBadge = shape.width <= 64 && shape.height <= 64;

      // 1. Soften sharp rectangles into distortion-free rounded shapes
      if (!isFullCanvasBackdrop && isPlainSharpRectanglePath(shape.path)) {
        if (isThinStrip) {
          const r = Math.min(shape.width, shape.height) / 2;
          const geom = buildRoundedRectGeometry(shape.width, shape.height, r);
          shape.path = geom.path;
          shape.viewBox = geom.viewBox;
        } else if (isPill) {
          const geom = buildRoundedRectGeometry(
            shape.width,
            shape.height,
            Math.min(shape.height / 2, 22),
          );
          shape.path = geom.path;
          shape.viewBox = geom.viewBox;
        } else if (isContentCard) {
          const geom = buildRoundedRectGeometry(shape.width, shape.height, theme.cardRadius);
          shape.path = geom.path;
          shape.viewBox = geom.viewBox;
        } else {
          const geom = buildRoundedRectGeometry(
            shape.width,
            shape.height,
            Math.min(theme.cardRadius, 12),
          );
          shape.path = geom.path;
          shape.viewBox = geom.viewBox;
        }
      }

      // 2. Harmonize fills & add subtle warm shadow / border to cards
      const fill = shape.fill || '';
      if (isFullCanvasBackdrop) {
        shape.fill = theme.canvasBg;
      } else if (isContentCard) {
        if (isNearWhite(fill)) {
          shape.fill = theme.cardBg;
          shape.outline = {
            style: shape.outline?.style || 'solid',
            width: Math.min(shape.outline?.width || 1.5, 2),
            color: theme.borderColor,
          };
          shape.shadow = { h: 0, v: 6, blur: 18, color: theme.shadowColor };
        } else if (isVeryLightTint(fill)) {
          shape.fill = theme.cardTints[tintCycle % theme.cardTints.length];
          tintCycle += 1;
          shape.outline = {
            style: shape.outline?.style || 'dashed',
            width: 1.5,
            color: theme.borderColor,
          };
          shape.shadow = { h: 0, v: 4, blur: 14, color: theme.shadowColor };
        } else {
          // Colored callout/header block
          shape.fill = accentPalette[accentCycle % accentPalette.length];
          accentCycle += 1;
        }
      } else if (isThinStrip || isSmallBadge || isPill) {
        if (fill && !isNearWhite(fill) && !isVeryLightTint(fill)) {
          shape.fill = accentPalette[accentCycle % accentPalette.length];
          accentCycle += 1;
        } else if (isVeryLightTint(fill)) {
          shape.fill = theme.cardTints[tintCycle % theme.cardTints.length];
          tintCycle += 1;
        }
      }

      if (shape.text) {
        const fs = extractMaxFontSizePx(shape.text.content);
        const isHeadingLike = fs >= 22 || isPill || isSmallBadge;
        const font = isHeadingLike ? theme.titleFont : theme.bodyFont;
        const textColor = isDarkInk(shape.text.defaultColor || '')
          ? theme.titleColor
          : shape.text.defaultColor;
        shape.text = {
          ...shape.text,
          defaultFontName: font,
          defaultColor: textColor,
          content: replaceInlineFontAndInk(
            shape.text.content,
            font,
            isHeadingLike ? theme.titleColor : theme.bodyColor,
            isHeadingLike,
          ),
        };
      }

      return shape;
    }

    if (el.type === 'text') {
      const textEl = { ...el } as PPTTextElement;
      const fs = extractMaxFontSizePx(textEl.content);
      const isTitle = fs >= 24 || (textEl.top <= 110 && fs >= 20);
      const font = isTitle ? theme.titleFont : theme.bodyFont;
      const ink = isTitle ? theme.titleColor : theme.bodyColor;
      textEl.defaultFontName = font;
      if (isDarkInk(textEl.defaultColor || '')) {
        textEl.defaultColor = ink;
      }
      textEl.content = replaceInlineFontAndInk(textEl.content, font, ink, isTitle);
      return textEl;
    }

    if (el.type === 'line') {
      return {
        ...el,
        color: theme.primary,
      };
    }

    return el;
  });

  return {
    background: { type: 'solid', color: theme.canvasBg },
    elements: restyledElements,
  };
}
