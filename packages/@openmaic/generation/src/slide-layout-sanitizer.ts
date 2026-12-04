/**
 * Deterministic post-generation layout & cute-storybook aesthetics sanitizer.
 *
 * Catches and repairs high-frequency LLM slide generation defects AND applies
 * automatic cream-pastel softening without any extra model latency:
 *   1. Removes broken standalone ASCII brace/bracket hacks (`{`, `}`, `┌┐`).
 *   2. Resolves & validates built-in cute vector stickers (`sticker:<id>` -> `/stickers/<id>.svg`),
 *      dropping hallucinated IDs, locking aspect ratio, capping decorative clutter,
 *      and keeping stickers clear of text boxes.
 *   3. Auto-softens stiff sharp rectangular cards, pills, and thin strips into
 *      distortion-free rounded rectangle paths (`viewBox: [width, height]`) and
 *      injects subtle warm floating shadows on unshadowed light cards.
 *   4. Snaps short badge text (`1`, `2`, `3`, `?`, `A`) onto small circular/pill
 *      shapes underneath with dead-center alignment and auto-widens tight pills.
 *   5. Clamps excessive line stroke widths (`width > 6`) and off-canvas coordinates.
 *   6. Resolves vertical text-on-text collisions and bottom card border overflows.
 */
import type { PPTElement, PPTImageElement, PPTShapeElement, PPTTextElement } from '@openmaic/dsl';
import type { GeneratedSlideData } from './pipeline-types.js';
import {
  buildRoundedRectGeometry,
  isPlainSharpRectanglePath,
  resolveStickerReference,
} from './slide-visual-themes.js';

const CANVAS_W = 1000;
const CANVAS_H = 562.5;
const SAFE_MIN_X = 24;
const SAFE_MAX_X = CANVAS_W - 24;
const SAFE_MIN_Y = 20;
const SAFE_MAX_Y = CANVAS_H - 22;

const BROKEN_ASCII_ART_RE = /^[{}[\]()┌┐└┘├┤┬┴┼─━│┃~～_＿\-—═║╔╗╚╝]+$/;
const MAX_STICKERS_PER_SLIDE = 18; // Allows up to ~14 small counting manipulatives + 4 mascot/accent stickers

function stripHtml(html: string): string {
  return (html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMaxFontSize(html: string): number {
  let max = 16;
  const re = /font-size\s*:\s*(\d+(?:\.\d+)?)px/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > max) max = val;
  }
  return max;
}

function estimateMinTextHeight(el: PPTTextElement): number {
  const fontSize = extractMaxFontSize(el.content);
  const paragraphs = el.content
    .split(/<\/p\s*>/i)
    .map((chunk) => stripHtml(chunk))
    .filter(Boolean);
  const usableW = Math.max(40, (el.width || 200) - 20);
  const charsPerLine = Math.max(2, Math.floor(usableW / Math.max(10, fontSize)));
  let lines = 0;
  for (const p of paragraphs.length > 0 ? paragraphs : [stripHtml(el.content)]) {
    lines += Math.max(1, Math.ceil(p.length / charsPerLine));
  }
  const lineH = fontSize * (el.lineHeight ?? 1.45);
  return Math.ceil(lines * lineH + 20);
}

function ensureCenteredHtml(html: string): string {
  if (!html) return html;
  if (/text-align\s*:/i.test(html)) return html;
  if (/<p\b[^>]*style="/i.test(html)) {
    return html.replace(/<p\b([^>]*style=")/i, '<p$1text-align: center; ');
  }
  if (/<p\b/i.test(html)) {
    return html.replace(/<p\b/i, '<p style="text-align: center;"');
  }
  return `<p style="text-align: center;">${html}</p>`;
}

function horizontalOverlapRatio(
  a: { left: number; width: number },
  b: { left: number; width: number },
): number {
  const start = Math.max(a.left, b.left);
  const end = Math.min(a.left + a.width, b.left + b.width);
  const inter = Math.max(0, end - start);
  const minW = Math.max(1, Math.min(a.width, b.width));
  return inter / minW;
}

function boxesOverlapArea(
  a: { left: number; top: number; width: number; height: number },
  b: { left: number; top: number; width: number; height: number },
): number {
  const ix = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left));
  const iy = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));
  return ix * iy;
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

export function sanitizeSlideElements(
  rawElements: GeneratedSlideData['elements'],
): GeneratedSlideData['elements'] {
  const list: PPTElement[] = [];
  let stickerCount = 0;

  for (const raw of rawElements as unknown as PPTElement[]) {
    if (!raw || typeof raw !== 'object') continue;

    // 1. Drop broken standalone ASCII brace/bracket hacks (e.g. `{`, `}`)
    if (raw.type === 'text') {
      const plain = stripHtml(raw.content);
      if (plain.length > 0 && plain.length <= 4 && BROKEN_ASCII_ART_RE.test(plain)) {
        continue;
      }
    }

    // 1b. Resolve & validate built-in cute SVG stickers (`sticker:<id>` -> `/stickers/<id>.svg`)
    if (raw.type === 'image') {
      const img = raw as PPTImageElement;
      const stickerResolved = resolveStickerReference(img.src || '');
      if (stickerResolved === null) {
        // Hallucinated unknown sticker ID — drop cleanly to avoid broken image icon
        continue;
      }
      if (typeof stickerResolved === 'string') {
        if (stickerCount >= MAX_STICKERS_PER_SLIDE) continue;
        stickerCount += 1;
        // All built-in stickers are square 120x120 SVGs — lock 1:1 aspect ratio so they never squish
        const side = Math.max(24, Math.min(220, Math.round(Math.min(img.width || 64, img.height || 64))));
        list.push({
          ...img,
          src: stickerResolved,
          width: side,
          height: side,
          fixedRatio: true,
        });
        continue;
      }
    }

    // 2. Clamp runaway line stroke widths (e.g. width=60 creates 180px arrowheads)
    if (raw.type === 'line') {
      const clampedW = typeof raw.width === 'number' ? Math.min(Math.max(raw.width, 1), 6) : 3;
      list.push({ ...raw, width: clampedW });
      continue;
    }

    // 3. Auto-soften stiff sharp rectangle cards/pills + ensure shape.text middle alignment
    if (raw.type === 'shape') {
      const shape: PPTShapeElement = { ...raw };
      if (shape.text) {
        shape.text = {
          ...shape.text,
          align: shape.text.align ?? 'middle',
        };
      }

      const isFullCanvasBackdrop = shape.width >= 940 && shape.height >= 510;
      const isThinStrip = shape.height <= 10 || shape.width <= 10;
      const isPill = shape.height >= 24 && shape.height <= 46 && shape.width >= 60;
      const isContentCard = shape.width >= 140 && shape.height >= 64 && !isFullCanvasBackdrop;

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
          const geom = buildRoundedRectGeometry(shape.width, shape.height, 18);
          shape.path = geom.path;
          shape.viewBox = geom.viewBox;
        } else if (shape.width >= 24 && shape.height >= 24) {
          const geom = buildRoundedRectGeometry(shape.width, shape.height, 10);
          shape.path = geom.path;
          shape.viewBox = geom.viewBox;
        }
      }

      // Inject subtle warm floating shadow & gentle border on flat unshadowed light cards
      if (isContentCard && !shape.shadow) {
        const lum = hexLuminance(shape.fill || '');
        if (lum !== null && lum >= 0.86) {
          shape.shadow = {
            h: 0,
            v: 6,
            blur: 18,
            color: 'rgba(150, 122, 96, 0.13)',
          };
          if (!shape.outline && lum >= 0.94) {
            shape.outline = {
              style: 'solid',
              width: 1.5,
              color: '#EFE3D6',
            };
          }
        }
      }

      list.push(shape);
      continue;
    }

    list.push({ ...raw });
  }

  // 4. Snap short badge texts (1, 2, 3, ?, A, B) squarely onto small underlying shapes
  const snappedBadgeIndices = new Set<number>();
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (el.type !== 'text') continue;
    const plain = stripHtml(el.content);
    if (plain.length === 0 || plain.length > 4) continue;
    if (el.width > 96 || el.height > 80) continue;

    const cx = el.left + el.width / 2;
    const cy = el.top + el.height / 2;

    let matchedShape: PPTShapeElement | null = null;
    let bestDist = Infinity;
    for (let j = i - 1; j >= 0; j--) {
      const cand = list[j];
      if (cand.type !== 'shape') continue;
      if (cand.width > 76 || cand.height > 76 || cand.width < 18 || cand.height < 18) continue;
      const scx = cand.left + cand.width / 2;
      const scy = cand.top + cand.height / 2;
      const dist = Math.hypot(cx - scx, cy - scy);
      if (dist <= Math.max(cand.width, cand.height) * 0.85 && dist < bestDist) {
        bestDist = dist;
        matchedShape = cand;
      }
    }

    if (matchedShape) {
      list[i] = {
        ...el,
        left: matchedShape.left,
        top: matchedShape.top,
        width: matchedShape.width,
        height: matchedShape.height,
        vAlign: 'middle',
        lineHeight: 1.1,
        content: ensureCenteredHtml(el.content),
      };
      snappedBadgeIndices.add(i);
    }
  }

  // 4b. Auto-widen compact pill badges so short labels never wrap their last character
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (el.type === 'shape' && el.text && el.height <= 46 && el.width >= 60 && el.width <= 320) {
      const plain = stripHtml(el.text.content);
      if (plain.length >= 2 && plain.length <= 18) {
        const fs = extractMaxFontSize(el.text.content);
        const neededW = Math.ceil(plain.length * fs * 1.12 + 32);
        if (neededW > el.width && el.left + neededW <= SAFE_MAX_X) {
          const nextW = Math.min(neededW, 380);
          const geom = buildRoundedRectGeometry(nextW, el.height, Math.min(el.height / 2, 22));
          list[i] = {
            ...el,
            width: nextW,
            path: isPlainSharpRectanglePath(el.path) || el.viewBox[0] === Math.round(el.width * 10) / 10 ? geom.path : el.path,
            viewBox: isPlainSharpRectanglePath(el.path) || el.viewBox[0] === Math.round(el.width * 10) / 10 ? geom.viewBox : el.viewBox,
          };
        }
      }
      continue;
    }
    if (el.type === 'text' && !snappedBadgeIndices.has(i) && el.height <= 46) {
      const plain = stripHtml(el.content);
      if (plain.length < 2 || plain.length > 18) continue;
      const fs = extractMaxFontSize(el.content);
      const neededW = Math.ceil(plain.length * fs * 1.12 + 24);
      if (neededW <= el.width) continue;

      const cx = el.left + el.width / 2;
      const cy = el.top + el.height / 2;
      for (let j = i - 1; j >= 0; j--) {
        const cand = list[j];
        if (cand.type !== 'shape') continue;
        if (cand.height > 48 || cand.width < 60 || cand.width > 340) continue;
        if (
          cx >= cand.left &&
          cx <= cand.left + cand.width &&
          cy >= cand.top &&
          cy <= cand.top + cand.height
        ) {
          const targetW = Math.min(Math.max(neededW, cand.width), 380);
          if (cand.left + targetW <= SAFE_MAX_X) {
            const geom = buildRoundedRectGeometry(targetW, cand.height, Math.min(cand.height / 2, 22));
            list[j] = { ...cand, width: targetW, path: geom.path, viewBox: geom.viewBox };
            list[i] = { ...el, left: cand.left, width: targetW, vAlign: 'middle' };
          }
          break;
        }
      }
    }
  }

  // 5. Clamp box elements inside safe canvas boundaries
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (el.type === 'line') continue;
    if (!('width' in el) || !('height' in el)) continue;
    let left = el.left;
    let top = el.top;
    let width = el.width;
    let height = el.height;

    if (width > SAFE_MAX_X - SAFE_MIN_X) width = SAFE_MAX_X - SAFE_MIN_X;
    if (height > SAFE_MAX_Y - SAFE_MIN_Y) height = SAFE_MAX_Y - SAFE_MIN_Y;
    if (left < SAFE_MIN_X) left = SAFE_MIN_X;
    if (top < SAFE_MIN_Y) top = SAFE_MIN_Y;
    if (left + width > SAFE_MAX_X) left = Math.max(SAFE_MIN_X, SAFE_MAX_X - width);
    if (top + height > SAFE_MAX_Y) top = Math.max(SAFE_MIN_Y, SAFE_MAX_Y - height);

    if (left !== el.left || top !== el.top || width !== el.width || height !== el.height) {
      list[i] = { ...el, left, top, width, height } as PPTElement;
    }
  }

  // 6. Resolve vertical collisions among sibling text elements in the same column
  const textIndices = list
    .map((el, idx) => ({ el, idx }))
    .filter(
      (item): item is { el: PPTTextElement; idx: number } =>
        item.el.type === 'text' && !snappedBadgeIndices.has(item.idx),
    )
    .sort((a, b) => a.el.top - b.el.top);

  for (let aPos = 0; aPos < textIndices.length; aPos++) {
    const aIdx = textIndices[aPos].idx;
    const a = list[aIdx] as PPTTextElement;
    for (let bPos = aPos + 1; bPos < textIndices.length; bPos++) {
      const bIdx = textIndices[bPos].idx;
      const b = list[bIdx] as PPTTextElement;
      if (horizontalOverlapRatio(a, b) < 0.45) continue;

      const aBottom = a.top + a.height;
      if (aBottom <= b.top + 2) continue;

      const minA = estimateMinTextHeight(a);
      if (minA < a.height && a.top + minA <= b.top) {
        list[aIdx] = { ...a, height: Math.max(minA, b.top - a.top - 4) };
        continue;
      }

      const desiredTop = a.top + Math.min(a.height, Math.max(minA, 38)) + 4;
      if (desiredTop > b.top && desiredTop + b.height <= SAFE_MAX_Y) {
        list[bIdx] = { ...b, top: desiredTop };
      }
    }
  }

  // 7. Keep card-contained text from sitting on top of the card's bottom border
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (el.type !== 'text' || snappedBadgeIndices.has(i)) continue;
    const cx = el.left + el.width / 2;
    const cy = el.top + el.height / 2;

    let cardIdx = -1;
    let cardArea = Infinity;
    for (let j = i - 1; j >= 0; j--) {
      const cand = list[j];
      if (cand.type !== 'shape') continue;
      if (cand.width < 180 || cand.height < 90) continue;
      if (
        cx >= cand.left &&
        cx <= cand.left + cand.width &&
        cy >= cand.top &&
        cy <= cand.top + cand.height + 24
      ) {
        const area = cand.width * cand.height;
        if (area < cardArea) {
          cardArea = area;
          cardIdx = j;
        }
      }
    }
    if (cardIdx < 0) continue;

    const card = list[cardIdx] as PPTShapeElement;
    const minNeededH = estimateMinTextHeight(el);
    const effectiveBottom = el.top + Math.min(el.height, minNeededH);
    const cardBottom = card.top + card.height;
    if (effectiveBottom > cardBottom - 10) {
      const neededCardBottom = Math.min(SAFE_MAX_Y, effectiveBottom + 14);
      if (neededCardBottom > cardBottom) {
        const nextH = neededCardBottom - card.top;
        const geom = buildRoundedRectGeometry(card.width, nextH, 18);
        list[cardIdx] = {
          ...card,
          height: nextH,
          path: card.viewBox[1] === Math.round(card.height * 10) / 10 ? geom.path : card.path,
          viewBox: card.viewBox[1] === Math.round(card.height * 10) / 10 ? geom.viewBox : card.viewBox,
        };
      }
    }
  }

  // 8. Guard stickers against heavily overlapping body text boxes (nudge left/right if safe)
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (el.type !== 'image' || !(el.src || '').startsWith('/stickers/')) continue;
    const stickerArea = el.width * el.height;
    if (stickerArea <= 0) continue;

    for (let j = 0; j < list.length; j++) {
      const txt = list[j];
      if (txt.type !== 'text') continue;
      const overlap = boxesOverlapArea(el, txt);
      if (overlap / stickerArea < 0.25) continue;

      // Try nudging sticker cleanly to the left or right of the text box
      const tryLeft = txt.left - el.width - 12;
      const tryRight = txt.left + txt.width + 12;
      if (tryLeft >= SAFE_MIN_X) {
        list[i] = { ...el, left: tryLeft };
      } else if (tryRight + el.width <= SAFE_MAX_X) {
        list[i] = { ...el, left: tryRight };
      }
      break;
    }
  }

  return list as unknown as GeneratedSlideData['elements'];
}
