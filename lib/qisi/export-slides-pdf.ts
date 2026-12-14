'use client';

/**
 * Client-Side 2x High-Fidelity Zero-Reflow PDF Exporter (`1920 × 1080` per slide).
 *
 * Uses HTML5 Canvas 2D with browser-loaded Chinese fonts (ZCOOL KuaiLe, LXGW WenKai,
 * Noto Sans SC), crisp SVG-to-Image rasterization for shapes/stickers/maps/STEM widgets,
 * and `pdf-lib` to assemble a landscape 16:9 PDF (`960 × 540 pt`) with zero font reflow.
 */

import { PDFDocument } from 'pdf-lib';
import { saveAs } from 'file-saver';
import type {
  PPTElement,
  PPTImageElement,
  PPTLatexElement,
  PPTLineElement,
  PPTShapeElement,
  PPTTableElement,
  PPTTextElement,
  Slide,
} from '@openmaic/dsl';
import type { Scene, SlideContent } from '@/lib/types/stage';

const LOGICAL_W = 1000;
const LOGICAL_H = 562.5;
const SCALE = 1.92; // 1920 x 1080 exact Full HD 2x crisp rendering
const CANVAS_W = Math.round(LOGICAL_W * SCALE);
const CANVAS_H = Math.round(LOGICAL_H * SCALE);

async function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try {
    let resolvedSrc = src;
    if (src.startsWith('/')) {
      // Same-origin SVG/PNG asset -> fetch as blob URL so canvas stays untainted
      const res = await fetch(src);
      if (res.ok) {
        const blob = await res.blob();
        resolvedSrc = URL.createObjectURL(blob);
      }
    }
    return await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve(null), 6000);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = resolvedSrc;
    });
  } catch {
    return null;
  }
}

interface ParsedParagraph {
  text: string;
  fontSize: number;
  color: string;
  bold: boolean;
  align: CanvasTextAlign;
  fontFamily: string;
}

function parseHtmlParagraphs(
  html: string,
  defaultColor: string,
  defaultFont: string,
  defaultSize = 18,
): ParsedParagraph[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${html || ''}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return [];

  const blocks: Element[] = [];
  const collect = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    if (tag === 'p' || tag === 'li' || tag === 'h1' || tag === 'h2' || tag === 'h3') {
      blocks.push(node);
      return;
    }
    if (node.children.length === 0) {
      if (node.textContent?.trim()) blocks.push(node);
      return;
    }
    for (const child of Array.from(node.children)) collect(child);
  };
  collect(root);
  if (blocks.length === 0 && root.textContent?.trim()) {
    blocks.push(root);
  }

  return blocks
    .map((el) => {
      const styleAttr = el.getAttribute('style') || '';
      const firstStyled = el.querySelector('[style]');
      const combinedStyle = `${styleAttr};${firstStyled?.getAttribute('style') || ''}`;
      const sizeMatch = /font-size:\s*(\d+(?:\.\d+)?)px/i.exec(combinedStyle);
      const colorMatch = /color:\s*([^;]+)/i.exec(combinedStyle);
      const alignMatch = /text-align:\s*(left|center|right)/i.exec(combinedStyle);
      const fontMatch = /font-family:\s*([^;]+)/i.exec(combinedStyle);
      const bold =
        /font-weight:\s*(bold|[6-9]00)/i.test(combinedStyle) ||
        Boolean(el.querySelector('strong, b'));
      const rawText = (el.textContent || '').replace(/\u00a0/g, ' ').trim();
      return {
        text: rawText,
        fontSize: sizeMatch ? Number(sizeMatch[1]) : defaultSize,
        color: colorMatch ? colorMatch[1].trim() : defaultColor || '#243447',
        bold,
        align: (alignMatch ? alignMatch[1].toLowerCase() : 'left') as CanvasTextAlign,
        fontFamily: fontMatch ? fontMatch[1].trim() : defaultFont || 'Noto Sans SC',
      };
    })
    .filter((p) => p.text.length > 0);
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  html: string,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    defaultColor?: string;
    defaultFont?: string;
    verticalAlign?: 'top' | 'middle' | 'bottom';
    padding?: number;
  },
) {
  const pad = opts.padding ?? 10;
  const paragraphs = parseHtmlParagraphs(
    html,
    opts.defaultColor || '#243447',
    opts.defaultFont || 'Noto Sans SC',
  );
  if (paragraphs.length === 0) return;

  const maxW = Math.max(20, w - pad * 2);
  const lines: { text: string; p: ParsedParagraph; lineH: number }[] = [];

  for (const p of paragraphs) {
    ctx.font = `${p.bold ? '700 ' : '400 '}${p.fontSize}px ${p.fontFamily}, "Noto Sans SC", sans-serif`;
    const lineH = p.fontSize * 1.45;
    let buf = '';
    for (const ch of Array.from(p.text)) {
      const next = buf + ch;
      if (buf && ctx.measureText(next).width > maxW) {
        lines.push({ text: buf, p, lineH });
        buf = ch;
      } else {
        buf = next;
      }
    }
    if (buf) lines.push({ text: buf, p, lineH });
  }

  const totalH = lines.reduce((sum, l) => sum + l.lineH, 0);
  let curY = y + pad;
  if (opts.verticalAlign === 'middle') {
    curY = y + Math.max(pad, (h - totalH) / 2);
  } else if (opts.verticalAlign === 'bottom') {
    curY = y + Math.max(pad, h - totalH - pad);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.textBaseline = 'top';

  for (const line of lines) {
    ctx.font = `${line.p.bold ? '700 ' : '400 '}${line.p.fontSize}px ${line.p.fontFamily}, "Noto Sans SC", sans-serif`;
    ctx.fillStyle = line.p.color;
    ctx.textAlign = line.p.align;
    const drawX =
      line.p.align === 'center'
        ? x + w / 2
        : line.p.align === 'right'
          ? x + w - pad
          : x + pad;
    ctx.fillText(line.text, drawX, curY);
    curY += line.lineH;
  }
  ctx.restore();
}

async function renderShapeElement(ctx: CanvasRenderingContext2D, el: PPTShapeElement) {
  const [vbW, vbH] = Array.isArray(el.viewBox) && el.viewBox.length === 2 ? el.viewBox : [200, 200];
  const stroke = el.outline?.color && (el.outline.width ?? 0) > 0 ? el.outline.color : 'none';
  const sw = el.outline?.width ? (el.outline.width * vbW) / Math.max(1, el.width) : 0;
  const dash = el.outline?.style === 'dashed' ? 'stroke-dasharray="6,4"' : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="${Math.ceil(el.width * 2)}" height="${Math.ceil(el.height * 2)}" preserveAspectRatio="none">
    <path d="${el.path}" fill="${el.fill || 'transparent'}" fill-opacity="${el.opacity ?? 1}" stroke="${stroke}" stroke-width="${sw}" ${dash}/>
  </svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const img = await loadImageSafe(url);
  if (img) {
    ctx.drawImage(img, 0, 0, el.width, el.height);
  }
  if (el.text?.content) {
    drawWrappedText(ctx, el.text.content, 0, 0, el.width, el.height, {
      defaultColor: el.text.defaultColor,
      defaultFont: el.text.defaultFontName,
      verticalAlign: el.text.align === 'top' ? 'top' : el.text.align === 'bottom' ? 'bottom' : 'middle',
      padding: 6,
    });
  }
}

async function renderElement(ctx: CanvasRenderingContext2D, el: PPTElement) {
  ctx.save();
  const cx = el.left + ('width' in el ? el.width / 2 : 0);
  const cy = el.top + ('height' in el ? el.height / 2 : 0);
  const rot = 'rotate' in el && typeof el.rotate === 'number' ? el.rotate : 0;

  if (rot) {
    ctx.translate(cx, cy);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }
  ctx.translate(el.left, el.top);

  if (el.type === 'shape') {
    await renderShapeElement(ctx, el as PPTShapeElement);
  } else if (el.type === 'text') {
    const tEl = el as PPTTextElement;
    if (tEl.fill) {
      ctx.fillStyle = tEl.fill;
      ctx.fillRect(0, 0, tEl.width, tEl.height);
    }
    drawWrappedText(ctx, tEl.content, 0, 0, tEl.width, tEl.height, {
      defaultColor: tEl.defaultColor,
      defaultFont: tEl.defaultFontName,
      verticalAlign: 'top',
      padding: 10,
    });
  } else if (el.type === 'image') {
    const imgEl = el as PPTImageElement;
    const img = await loadImageSafe(imgEl.src);
    if (img) {
      ctx.drawImage(img, 0, 0, imgEl.width, imgEl.height);
    }
  } else if (el.type === 'latex') {
    const lEl = el as PPTLatexElement;
    if (lEl.path) {
      const [lvbW, lvbH] = Array.isArray(lEl.viewBox) && lEl.viewBox.length === 2 ? lEl.viewBox : [200, 80];
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lvbW} ${lvbH}" width="${Math.ceil(lEl.width * 2)}" height="${Math.ceil(lEl.height * 2)}">
        <path d="${lEl.path}" fill="${lEl.color || '#1E293B'}"/>
      </svg>`;
      const img = await loadImageSafe(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
      if (img) ctx.drawImage(img, 0, 0, lEl.width, lEl.height);
    }
  } else if (el.type === 'line') {
    const ln = el as PPTLineElement;
    ctx.strokeStyle = ln.color || '#475569';
    ctx.lineWidth = ln.width || 2;
    if (ln.style === 'dashed') ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(ln.start[0], ln.start[1]);
    ctx.lineTo(ln.end[0], ln.end[1]);
    ctx.stroke();
  } else if (el.type === 'table') {
    const tb = el as PPTTableElement;
    const rows = tb.data || [];
    const rCount = Math.max(1, rows.length);
    const cCount = Math.max(1, rows[0]?.length || 1);
    const rowH = tb.height / rCount;
    const colW = tb.width / cCount;
    for (let r = 0; r < rows.length; r += 1) {
      for (let c = 0; c < rows[r].length; c += 1) {
        const cell = rows[r][c];
        const rx = c * colW;
        const ry = r * rowH;
        ctx.fillStyle = cell.style?.backcolor || (r === 0 ? '#E6F4F7' : '#FFFFFF');
        ctx.fillRect(rx, ry, colW, rowH);
        ctx.strokeStyle = tb.outline?.color || '#CBD5E1';
        ctx.lineWidth = tb.outline?.width || 1;
        ctx.strokeRect(rx, ry, colW, rowH);
        drawWrappedText(ctx, `<p>${cell.text || ''}</p>`, rx, ry, colW, rowH, {
          defaultColor: cell.style?.color || '#1E293B',
          verticalAlign: 'middle',
          padding: 6,
        });
      }
    }
  }

  ctx.restore();
}

async function renderSlideToPngBytes(slide: Slide): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持 Canvas 2D 渲染');

  ctx.scale(SCALE, SCALE);
  ctx.fillStyle =
    slide.background?.type === 'solid' && slide.background.color
      ? slide.background.color
      : '#FFFBF2';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  if (slide.background?.type === 'image' && slide.background.image?.src) {
    const bgImg = await loadImageSafe(slide.background.image.src);
    if (bgImg) ctx.drawImage(bgImg, 0, 0, LOGICAL_W, LOGICAL_H);
  }

  for (const el of slide.elements || []) {
    await renderElement(ctx, el);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG 编码失败'))), 'image/png', 0.96);
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export async function exportSlidesToHdPdf(
  courseTitle: string,
  scenes: readonly Scene[],
  onProgress?: (current: number, total: number) => void,
): Promise<{ pageCount: number }> {
  const slideScenes = scenes.filter((s) => s.content.type === 'slide');
  if (slideScenes.length === 0) {
    throw new Error('当前课件没有可导出的幻灯片页面。');
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(courseTitle || 'Qisi AI 备课课件');
  pdfDoc.setCreator('Qisi AI 教学创作台');

  const PAGE_W = 960;
  const PAGE_H = 540;

  for (let i = 0; i < slideScenes.length; i += 1) {
    onProgress?.(i + 1, slideScenes.length);
    const slide = (slideScenes[i].content as SlideContent).canvas;
    const pngBytes = await renderSlideToPngBytes(slide);
    const pngImg = await pdfDoc.embedPng(pngBytes);
    const page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    page.drawImage(pngImg, { x: 0, y: 0, width: PAGE_W, height: PAGE_H });
  }

  const pdfBytes = await pdfDoc.save();
  const safeName = (courseTitle || '备课课件').replace(/[\\/:*?"<>|]/g, '_');
  saveAs(new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }), `${safeName}-高清课件.pdf`);
  return { pageCount: slideScenes.length };
}
