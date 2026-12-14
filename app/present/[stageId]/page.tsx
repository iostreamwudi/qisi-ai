'use client';

/**
 * Pure Audience Projector Window (`/present/[stageId]`).
 *
 * Designed strictly for the classroom projector / interactive whiteboard extended display:
 *  - ZERO teacher teleprompter / ZERO notes / ZERO timer / ZERO next-slide preview
 *  - Supports BOTH `slide` AND `quiz` (随堂检测/测试题) pages with synced step-by-step
 *    answer reveals, glowing red laser pointer, and mirrored chalk/highlighter strokes
 *    over `BroadcastChannel`.
 */

import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Maximize2, MonitorPlay } from 'lucide-react';
import { SlideCanvas, SlideRendererProvider } from '@openmaic/renderer';
import { extractSlideRevealItems } from '@/lib/qisi/pptx-reveal-animations';
import {
  createPresenterChannel,
  type PresentationItem,
  type PresenterSyncMessage,
} from '@/lib/qisi/presenter-sync';
import { QuizSlideView } from '@/components/qisi/QuizSlideView';
import { cn } from '@/lib/utils';

export default function AudienceProjectorPage({
  params,
}: {
  readonly params: Promise<{ stageId: string }>;
}) {
  const { stageId } = use(params);
  const channelKey = decodeURIComponent(stageId || 'default');

  const [items, setItems] = useState<PresentationItem[]>([]);
  const [courseTitle, setCourseTitle] = useState('Qisi AI 课堂投屏');
  const [index, setIndex] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFsHint, setShowFsHint] = useState(true);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearInk = useCallback(() => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  useEffect(() => {
    document.title = `观众投屏 · ${courseTitle}`;
  }, [courseTitle]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const ch = createPresenterChannel(channelKey);
    if (!ch) return;
    channelRef.current = ch;

    const onMsg = (ev: MessageEvent<PresenterSyncMessage>) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'SYNC_DECK') {
        const nextItems: PresentationItem[] =
          Array.isArray(msg.items) && msg.items.length > 0
            ? msg.items
            : (msg.slides || []).map((slide, i) => ({
                kind: 'slide' as const,
                id: slide.id || `slide-${i}`,
                title: `第 ${i + 1} 页`,
                slide,
              }));
        setItems(nextItems);
        setCourseTitle(msg.courseTitle || 'Qisi AI 课堂投屏');
        setIndex(msg.index ?? 0);
        setRevealedCount(msg.revealedCount ?? 0);
        clearInk();
      } else if (msg.type === 'SYNC_STATE') {
        setIndex((prev) => {
          if (prev !== msg.index) clearInk();
          return msg.index;
        });
        setRevealedCount(msg.revealedCount ?? 0);
      } else if (msg.type === 'LASER') {
        setLaserPos(msg.x !== null && msg.y !== null ? { x: msg.x, y: msg.y } : null);
      } else if (msg.type === 'INK_CLEAR') {
        clearInk();
      } else if (msg.type === 'INK_POINT') {
        const canvas = inkCanvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;
        const px = msg.x * canvas.width;
        const py = msg.y * canvas.height;
        if (msg.action === 'start') {
          ctx.strokeStyle = msg.color || '#ef4444';
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
        } else if (msg.action === 'move') {
          ctx.lineTo(px, py);
          ctx.stroke();
        }
      } else if (msg.type === 'PRESENTER_CLOSED') {
        window.close();
      }
    };

    ch.addEventListener('message', onMsg);
    const announce = () => ch.postMessage({ type: 'AUDIENCE_READY' } satisfies PresenterSyncMessage);
    announce();
    const t1 = setTimeout(announce, 300);
    const t2 = setTimeout(announce, 1000);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      ch.removeEventListener('message', onMsg);
      ch.close();
      channelRef.current = null;
    };
  }, [channelKey, clearInk]);

  // Allow clicker keys even if focus accidentally lands on the projector screen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        channelRef.current?.postMessage({ type: 'AUDIENCE_NAV', delta: 1 } satisfies PresenterSyncMessage);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        channelRef.current?.postMessage({ type: 'AUDIENCE_NAV', delta: -1 } satisfies PresenterSyncMessage);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const currentItem = items[index] ?? null;
  const currentSlide = currentItem?.kind === 'slide' ? currentItem.slide : null;
  const revealItems = useMemo(
    () => (currentSlide ? extractSlideRevealItems(currentSlide) : []),
    [currentSlide],
  );

  const enterFullscreen = () => {
    const el = rootRef.current ?? document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  const bumpHint = () => {
    setShowFsHint(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setShowFsHint(false), 2600);
  };

  return (
    <div
      ref={rootRef}
      data-testid="qisi-audience-projector"
      onMouseMove={bumpHint}
      className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-black select-none"
    >
      {currentItem ? (
        <div
          className="relative aspect-video overflow-hidden bg-black shadow-2xl"
          style={{ width: 'min(100vw, calc(100vh * 16 / 9))' }}
        >
          {currentItem.kind === 'slide' ? (
            <>
              <SlideRendererProvider slide={currentItem.slide} classroomSizing>
                <SlideCanvas slide={currentItem.slide} canvasPercentage={100} />
              </SlideRendererProvider>

              {/* Step-by-step Answer Veils (pure visual mask — controlled by teacher console) */}
              {revealItems.map((item, stepIdx) => {
                if (stepIdx < revealedCount) return null;
                const el = item.element;
                return (
                  <div
                    key={item.elementId}
                    style={{
                      left: `${(el.left / 1000) * 100}%`,
                      top: `${(el.top / 562.5) * 100}%`,
                      width: `${(('width' in el ? el.width : 300) / 1000) * 100}%`,
                      height: `${(('height' in el ? el.height : 90) / 562.5) * 100}%`,
                    }}
                    className="pointer-events-none absolute z-20 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#0e7490]/45 bg-[#f0fdfa]/96 text-[#0e7490] shadow-sm backdrop-blur-md"
                  >
                    <Eye className="size-5 opacity-75" />
                    <span className="text-[13px] font-semibold">思考中 · 解析即将揭晓</span>
                  </div>
                );
              })}
            </>
          ) : (
            <QuizSlideView
              title={currentItem.title}
              questions={currentItem.questions}
              revealedCount={revealedCount}
            />
          )}

          {/* Mirrored Chalk/Highlighter Overlay */}
          <canvas
            ref={inkCanvasRef}
            width={1600}
            height={900}
            className="pointer-events-none absolute inset-0 z-30 h-full w-full"
          />

          {/* Mirrored Red Laser Pointer */}
          {laserPos ? (
            <div
              style={{ left: `${laserPos.x}%`, top: `${laserPos.y}%` }}
              className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            >
              <span className="block size-4 rounded-full bg-red-500 shadow-[0_0_18px_7px_rgba(239,68,68,0.9)] ring-2 ring-white" />
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center text-zinc-300">
          <MonitorPlay className="size-10 text-cyan-400 animate-pulse" />
          <div className="text-[16px] font-medium">观众投屏窗口已就绪</div>
          <p className="max-w-sm text-[13px] text-zinc-400">
            请将本窗口拖到教室投影仪 / 一体机扩展屏，正在与教师演讲者控制台建立实时同步…
          </p>
        </div>
      )}

      {/* Subtle auto-hiding Fullscreen button ONLY when not yet fullscreen */}
      {!isFullscreen ? (
        <button
          type="button"
          onClick={enterFullscreen}
          className={cn(
            'fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-full border border-white/20 bg-zinc-900/90 px-4 py-2 text-[13px] font-medium text-white shadow-xl backdrop-blur-md transition-opacity hover:bg-[#0e7490]',
            showFsHint ? 'opacity-100' : 'opacity-0',
          )}
        >
          <Maximize2 className="size-4" />
          拖到教室大屏后点此全屏投屏（无提词稿）
        </button>
      ) : null}
    </div>
  );
}
