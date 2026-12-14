'use client';

/**
 * Qisi AI Clean Classroom Fullscreen Presentation Mode (`▶ 全屏上课`).
 *
 * Features built for real K12 classroom interactive whiteboards & clickers:
 *  - True 16:9 dark-framed browser fullscreen projection
 *  - Clicker & keyboard navigation (→ / Space / PageDown / ← / PageUp / Esc)
 *  - Step-by-step click-to-reveal answer veils (`qisi-reveal-*` elements)
 *  - Auto-hiding bottom floating control dock
 *  - Red laser pointer (`L`), temporary classroom chalk/highlighter pen (`P`) + Clear (`C`)
 *  - Collapsible teacher teleprompter (`N`) displaying current slide's verbatim script
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  Eye,
  EyeOff,
  FileText,
  PenTool,
  Pointer,
  RotateCcw,
  X,
} from 'lucide-react';
import { SlideCanvas, SlideRendererProvider } from '@openmaic/renderer';
import type { Scene, SlideContent } from '@/lib/types/stage';
import { extractSlideRevealItems } from '@/lib/qisi/pptx-reveal-animations';
import { cn } from '@/lib/utils';

type InkColor = '#ef4444' | '#f59e0b' | '#06b6d4';

function getSceneSpeechScript(scene: Scene | undefined): string {
  if (!scene || !Array.isArray(scene.actions)) return '';
  const parts: string[] = [];
  for (const act of scene.actions) {
    if (act && act.type === 'speech' && 'text' in act && typeof act.text === 'string') {
      const trimmed = act.text.trim();
      if (trimmed) parts.push(trimmed);
    }
  }
  return parts.join('\n\n');
}

export function ClassroomFullscreenPlayer({
  open,
  onClose,
  scenes,
  initialSceneId,
  courseTitle,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly scenes: readonly Scene[];
  readonly initialSceneId?: string | null;
  readonly courseTitle?: string;
}) {
  const slideScenes = useMemo(
    () => scenes.filter((s) => s.content.type === 'slide'),
    [scenes],
  );
  const initialIndex = useMemo(() => {
    if (!initialSceneId) return 0;
    const idx = slideScenes.findIndex((s) => s.id === initialSceneId);
    return idx >= 0 ? idx : 0;
  }, [slideScenes, initialSceneId]);

  const [index, setIndex] = useState(initialIndex);
  const [revealedCount, setRevealedCount] = useState(0);
  const [tool, setTool] = useState<'none' | 'laser' | 'pen'>('none');
  const [inkColor, setInkColor] = useState<InkColor>('#ef4444');
  const [showNotes, setShowNotes] = useState(false);
  const [dockVisible, setDockVisible] = useState(true);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentScene = slideScenes[index];
  const currentSlide = currentScene ? (currentScene.content as SlideContent).canvas : null;
  const revealItems = useMemo(
    () => (currentSlide ? extractSlideRevealItems(currentSlide) : []),
    [currentSlide],
  );
  const scriptText = useMemo(() => getSceneSpeechScript(currentScene), [currentScene]);

  const clearInk = useCallback(() => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  useEffect(() => {
    if (!open) return;
    setIndex(initialIndex);
    setRevealedCount(0);
    setTool('none');
    const el = rootRef.current;
    if (el && el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
    return () => {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [open, initialIndex]);

  useEffect(() => {
    setRevealedCount(0);
    clearInk();
  }, [index, clearInk]);

  const bumpDock = useCallback(() => {
    setDockVisible(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => setDockVisible(false), 3200);
  }, []);

  const goNext = useCallback(() => {
    if (revealedCount < revealItems.length) {
      setRevealedCount((c) => Math.min(revealItems.length, c + 1));
      return;
    }
    setIndex((i) => Math.min(slideScenes.length - 1, i + 1));
  }, [revealedCount, revealItems.length, slideScenes.length]);

  const goPrev = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown' || e.key === 'Enter') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'Backspace') {
        e.preventDefault();
        goPrev();
      } else if (e.key.toLowerCase() === 'l') {
        setTool((t) => (t === 'laser' ? 'none' : 'laser'));
      } else if (e.key.toLowerCase() === 'p') {
        setTool((t) => (t === 'pen' ? 'none' : 'pen'));
      } else if (e.key.toLowerCase() === 'c') {
        clearInk();
      } else if (e.key.toLowerCase() === 'n') {
        setShowNotes((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, goNext, goPrev, onClose, clearInk]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool !== 'pen') return;
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    bumpDock();
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (tool === 'laser') {
      setLaserPos({
        x: ((e.clientX - rect.left) / rect.width) * 100,
        y: ((e.clientY - rect.top) / rect.height) * 100,
      });
    } else {
      setLaserPos(null);
    }
    if (tool !== 'pen' || !drawingRef.current) return;
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleCanvasPointerUp = () => {
    drawingRef.current = false;
  };

  if (!open || !currentSlide) return null;

  return (
    <div
      ref={rootRef}
      data-testid="qisi-classroom-fullscreen"
      onMouseMove={bumpDock}
      className="fixed inset-0 z-[120] flex flex-col bg-[#0b0f14] text-white select-none"
    >
      {/* Main 16:9 Stage Viewport + Optional Collapsible Teleprompter */}
      <div className="relative flex flex-1 min-h-0 items-center justify-center p-3 sm:p-5 gap-4">
        <div
          className="relative aspect-video max-h-full max-w-full w-full overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/10"
          style={{ width: showNotes ? 'min(100%, calc((100vh - 88px) * 16 / 9), calc(100vw - 360px))' : 'min(100%, calc((100vh - 64px) * 16 / 9))' }}
          onClick={() => {
            if (tool === 'none') goNext();
          }}
        >
          <SlideRendererProvider slide={currentSlide} classroomSizing>
            <SlideCanvas slide={currentSlide} canvasPercentage={100} />
          </SlideRendererProvider>

          {/* Step-by-Step Click-to-Reveal Answer Veils */}
          {revealItems.map((item, stepIdx) => {
            if (stepIdx < revealedCount) return null;
            const el = item.element;
            const leftPct = (el.left / 1000) * 100;
            const topPct = (el.top / 562.5) * 100;
            const widthPct = (('width' in el ? el.width : 300) / 1000) * 100;
            const heightPct = (('height' in el ? el.height : 90) / 562.5) * 100;
            return (
              <button
                key={item.elementId}
                type="button"
                data-testid={`qisi-reveal-veil-${stepIdx}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setRevealedCount((c) => Math.max(c, stepIdx + 1));
                }}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  width: `${widthPct}%`,
                  height: `${heightPct}%`,
                }}
                className="absolute z-20 flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#0e7490]/60 bg-[#f0fdfa]/95 px-4 text-center text-[#0e7490] shadow-md backdrop-blur-md transition-all hover:bg-[#ccfbf1]"
              >
                <Eye className="size-5" />
                <span className="text-[13px] font-semibold">
                  点击或按空格揭示第 {stepIdx + 1} 步解析
                </span>
              </button>
            );
          })}

          {/* Temporary Chalk / Highlighter Drawing Canvas Overlay */}
          <canvas
            ref={inkCanvasRef}
            width={1600}
            height={900}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerLeave={() => {
              drawingRef.current = false;
              setLaserPos(null);
            }}
            className={cn(
              'absolute inset-0 z-30 h-full w-full',
              tool === 'pen'
                ? 'cursor-crosshair pointer-events-auto'
                : tool === 'laser'
                  ? 'cursor-none pointer-events-auto'
                  : 'pointer-events-none',
            )}
          />

          {/* Glowing Laser Pointer Dot */}
          {tool === 'laser' && laserPos ? (
            <div
              style={{ left: `${laserPos.x}%`, top: `${laserPos.y}%` }}
              className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            >
              <span className="block size-4 rounded-full bg-red-500 shadow-[0_0_16px_6px_rgba(239,68,68,0.85)] ring-2 ring-white" />
            </div>
          ) : null}
        </div>

        {/* Collapsible Teacher Teleprompter Drawer */}
        {showNotes ? (
          <aside className="flex h-full max-h-[82vh] w-[320px] shrink-0 flex-col rounded-2xl border border-white/15 bg-zinc-900/90 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-cyan-300">
                <FileText className="size-4" />
                本页教师提词稿
              </div>
              <button
                type="button"
                onClick={() => setShowNotes(false)}
                className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-3 flex-1 overflow-y-auto whitespace-pre-wrap text-[13.5px] leading-relaxed text-zinc-200">
              {scriptText || '本页暂无逐字提词稿，可结合幻灯片要点自由展开讲解。'}
            </div>
            <div className="mt-3 border-t border-white/10 pt-2 text-[11px] text-zinc-400">
              快捷键：空格/→ 揭示与翻页 · L 激光笔 · P 画笔 · C 擦除 · N 提词稿
            </div>
          </aside>
        ) : null}
      </div>

      {/* Auto-Hiding Floating Bottom Control Dock */}
      <div
        className={cn(
          'pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 transition-opacity duration-300',
          dockVisible ? 'opacity-100' : 'opacity-0',
        )}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/15 bg-zinc-900/90 px-3 py-1.5 text-[12.5px] shadow-2xl backdrop-blur-lg"
        >
          <span className="hidden max-w-[140px] truncate px-2 text-[11.5px] text-zinc-400 md:inline">
            {courseTitle || '课堂放映'}
          </span>

          <button
            type="button"
            disabled={index === 0}
            onClick={goPrev}
            title="上一页 (←)"
            className="rounded-full p-1.5 hover:bg-white/10 disabled:opacity-35"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-[68px] text-center font-mono text-[12px] text-zinc-200">
            {index + 1} / {slideScenes.length}
          </span>
          <button
            type="button"
            disabled={index >= slideScenes.length - 1 && revealedCount >= revealItems.length}
            onClick={goNext}
            title="下一页 / 揭示答案 (→ 或 空格)"
            className="rounded-full p-1.5 hover:bg-white/10 disabled:opacity-35"
          >
            <ChevronRight className="size-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-white/15" />

          {/* Laser Pointer */}
          <button
            type="button"
            onClick={() => setTool((t) => (t === 'laser' ? 'none' : 'laser'))}
            title="激光笔 (L)"
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors',
              tool === 'laser' ? 'bg-red-500/25 text-red-300 ring-1 ring-red-400/50' : 'hover:bg-white/10 text-zinc-300',
            )}
          >
            <Pointer className="size-3.5" />
            <span>激光笔</span>
          </button>

          {/* Chalk Pen + Colors + Clear */}
          <button
            type="button"
            onClick={() => setTool((t) => (t === 'pen' ? 'none' : 'pen'))}
            title="板书画笔 (P)"
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors',
              tool === 'pen' ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50' : 'hover:bg-white/10 text-zinc-300',
            )}
          >
            <PenTool className="size-3.5" />
            <span>画笔</span>
          </button>

          {tool === 'pen' ? (
            <div className="flex items-center gap-1 px-1">
              {(['#ef4444', '#f59e0b', '#06b6d4'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setInkColor(c)}
                  className={cn(
                    'size-4 rounded-full ring-offset-1 ring-offset-zinc-900',
                    inkColor === c && 'ring-2 ring-white',
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
              <button
                type="button"
                onClick={clearInk}
                title="擦除本页笔迹 (C)"
                className="ml-1 rounded-full p-1 text-zinc-300 hover:bg-white/10"
              >
                <Eraser className="size-3.5" />
              </button>
            </div>
          ) : null}

          {/* Reveal step trigger */}
          {revealItems.length > 0 ? (
            <>
              <span className="mx-1 h-4 w-px bg-white/15" />
              {revealedCount < revealItems.length ? (
                <button
                  type="button"
                  onClick={() => setRevealedCount((c) => Math.min(revealItems.length, c + 1))}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-emerald-300 hover:bg-emerald-500/30"
                >
                  <Eye className="size-3.5" />
                  <span>
                    揭示解析 ({revealedCount}/{revealItems.length})
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setRevealedCount(0)}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-zinc-300 hover:bg-white/10"
                >
                  <RotateCcw className="size-3.5" />
                  <span>重遮答案</span>
                </button>
              )}
            </>
          ) : null}

          <span className="mx-1 h-4 w-px bg-white/15" />

          {/* Teleprompter */}
          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            title="教师提词稿 (N)"
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors',
              showNotes ? 'bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/50' : 'hover:bg-white/10 text-zinc-300',
            )}
          >
            {showNotes ? <EyeOff className="size-3.5" /> : <FileText className="size-3.5" />}
            <span>提词稿</span>
          </button>

          {/* Exit */}
          <button
            type="button"
            onClick={onClose}
            title="退出全屏 (Esc)"
            className="ml-1 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-zinc-200 hover:bg-red-500/30 hover:text-white"
          >
            <X className="size-3.5" />
            <span>退出</span>
          </button>
        </div>
      </div>
    </div>
  );
}
