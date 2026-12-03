/**
 * Deterministic post-generation layout & aesthetics sanitizer for slides.
 *
 * Catches and repairs the highest-frequency LLM slide generation defects
 * without any extra model latency:
 *   1. Removes broken standalone ASCII brace/bracket hacks (`{`, `}`, `┌┐`)
 *      that LLMs emit with `rotate: 90` to fake horizontal curly braces
 *      before `rotate: 0` resets them into vertical text crashing through labels.
 *   2. Snaps short badge text (`1`, `2`, `3`, `?`, `A`) onto small circular/pill
 *      shapes underneath with dead-center alignment and compact line-height.
 *   3. Clamps excessive line stroke widths (`width > 6`) that produce giant arrows.
 *   4. Clamps off-canvas coordinates safely inside the 1000×562.5 slide viewport.
 *   5. Resolves vertical text-on-text collisions and bottom card border overflows.
 */
import type { PPTElement, PPTShapeElement, PPTTextElement } from '@openmaic/dsl';
import type { GeneratedSlideData } from './pipeline-types.js';

const CANVAS_W = 1000;
const CANVAS_H = 562.5;
const SAFE_MIN_X = 24;
const SAFE_MAX_X = CANVAS_W - 24;
const SAFE_MIN_Y = 20;
const SAFE_MAX_Y = CANVAS_H - 22;

const BROKEN_ASCII_ART_RE = /^[{}[\]()┌┐└┘├┤┬┴┼─━│┃~～_＿\-—═║╔╗╚╝]+$/;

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

export function sanitizeSlideElements(
  rawElements: GeneratedSlideData['elements'],
): GeneratedSlideData['elements'] {
  // Deep-shallow clone each element so we never mutate caller inputs
  const list: PPTElement[] = [];

  for (const raw of rawElements as unknown as PPTElement[]) {
    if (!raw || typeof raw !== 'object') continue;

    // 1. Drop broken standalone ASCII brace/bracket hacks (e.g. `{`, `}`)
    if (raw.type === 'text') {
      const plain = stripHtml(raw.content);
      if (plain.length > 0 && plain.length <= 4 && BROKEN_ASCII_ART_RE.test(plain)) {
        continue;
      }
    }

    // 2. Clamp runaway line stroke widths (e.g. width=60 creates 180px arrowheads)
    if (raw.type === 'line') {
      const clampedW = typeof raw.width === 'number' ? Math.min(Math.max(raw.width, 1), 6) : 3;
      list.push({ ...raw, width: clampedW });
      continue;
    }

    // 3. Ensure shape.text defaults to middle alignment
    if (raw.type === 'shape' && raw.text) {
      list.push({
        ...raw,
        text: {
          ...raw.text,
          align: raw.text.align ?? 'middle',
        },
      });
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

    // Find closest small shape behind this badge text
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

  // 4b. Auto-widen compact pill badges so short labels (e.g. "问号问总数：加法") never wrap their last character
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (el.type === 'shape' && el.text && el.height <= 46 && el.width >= 60 && el.width <= 320) {
      const plain = stripHtml(el.text.content);
      if (plain.length >= 2 && plain.length <= 18) {
        const fs = extractMaxFontSize(el.text.content);
        const neededW = Math.ceil(plain.length * fs * 1.12 + 28);
        if (neededW > el.width && el.left + neededW <= SAFE_MAX_X) {
          list[i] = { ...el, width: Math.min(neededW, 380) };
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

      // Check if sitting directly on a compact pill shape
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
            list[j] = { ...cand, width: targetW };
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

      // First try tightening `a.height` if it has excess empty slack
      const minA = estimateMinTextHeight(a);
      if (minA < a.height && a.top + minA <= b.top) {
        list[aIdx] = { ...a, height: Math.max(minA, b.top - a.top - 4) };
        continue;
      }

      // Otherwise nudge `b` downward cleanly if canvas has room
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

    // Find the innermost enclosing background card shape behind `el`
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
        list[cardIdx] = { ...card, height: neededCardBottom - card.top };
      }
    }
  }

  return list as unknown as GeneratedSlideData['elements'];
}
