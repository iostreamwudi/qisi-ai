'use client';

/**
 * Qisi AI Classroom Presentation Player — Dual Modes:
 *  1. `presenter` (WPS / PowerPoint 同款双屏演讲者模式):
 *     - Opens a 100% pure Audience Projector Window (`/present/[stageId]`) with ZERO
 *       teleprompter, ZERO notes, ZERO timer for the classroom projector / smartboard.
 *     - Keeps the teacher's laptop as a classic WPS Presenter Console:
 *       * Left: Live Current Slide with mirrored Laser Pointer (L) & 3-Color Chalk Pen (P)
 *       * Top-Right: Next Slide Preview + Elapsed Class Timer (Start / Pause / Reset)
 *       * Bottom-Right: Private Large-Font Teacher Teleprompter (A-/A+) — NEVER shown on projector!
 *     - Zero-latency sync via native `BroadcastChannel`.
 *  2. `single` (单屏纯净全屏模式):
 *     - For single-screen smartboards without a second display: pure 16:9 fullscreen with
 *       teleprompter hidden by default to prevent accidental projection leaks.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  ExternalLink,
  Eye,
  Lock,
  Monitor,
  MonitorPlay,
  Pause,
  PenTool,
  Play,
  Pointer,
  RotateCcw,
  X,
} from 'lucide-react';
import { SlideCanvas, SlideRendererProvider } from '@openmaic/renderer';
import type { QuizContent, Scene, SlideContent } from '@/lib/types/stage';
import { extractSlideRevealItems } from '@/lib/qisi/pptx-reveal-animations';
import {
  createPresenterChannel,
  type PresentationItem,
  type PresenterSyncMessage,
} from '@/lib/qisi/presenter-sync';
import { QuizSlideView } from '@/components/qisi/QuizSlideView';
import { cn } from '@/lib/utils';

type InkColor = '#ef4444' | '#f59e0b' | '#06b6d4';
export type PresentationMode = 'presenter' | 'single';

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

function formatTimer(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ClassroomFullscreenPlayer({
  open,
  onClose,
  scenes,
  initialSceneId,
  stageId,
  courseTitle,
  initialMode = 'presenter',
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly scenes: readonly Scene[];
  readonly initialSceneId?: string | null;
  readonly stageId?: string | null;
  readonly courseTitle?: string;
  readonly initialMode?: PresentationMode;
}) {
  const presentableScenes = useMemo(
    () => scenes.filter((s) => s.content.type === 'slide' || s.content.type === 'quiz'),
    [scenes],
  );
  const deckItems = useMemo<PresentationItem[]>(
    () =>
      presentableScenes.map((s) =>
        s.content.type === 'slide'
          ? {
              kind: 'slide' as const,
              id: s.id,
              title: s.title,
              slide: (s.content as SlideContent).canvas,
            }
          : {
              kind: 'quiz' as const,
              id: s.id,
              title: s.title,
              questions: (s.content as QuizContent).questions ?? [],
            },
      ),
    [presentableScenes],
  );
  const initialIndex = useMemo(() => {
    if (!initialSceneId) return 0;
    const idx = presentableScenes.findIndex((s) => s.id === initialSceneId);
    return idx >= 0 ? idx : 0;
  }, [presentableScenes, initialSceneId]);

  const channelKey = stageId || 'qisi_local_stage';

  const [viewMode, setViewMode] = useState<PresentationMode>(initialMode);
  const [index, setIndex] = useState(initialIndex);
  const [revealedCount, setRevealedCount] = useState(0);
  const [tool, setTool] = useState<'none' | 'laser' | 'pen'>('none');
  const [inkColor, setInkColor] = useState<InkColor>('#ef4444');
  const [dockVisible, setDockVisible] = useState(true);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [audienceConnected, setAudienceConnected] = useState(false);
  const [notesFontSize, setNotesFontSize] = useState(17);

  // Class timer
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const audienceWinRef = useRef<Window | null>(null);

  const currentScene = presentableScenes[index];
  const currentItem = deckItems[index] ?? null;
  const nextItem = deckItems[index + 1] ?? null;
  const currentSlide = currentItem?.kind === 'slide' ? currentItem.slide : null;
  const revealItems = useMemo(
    () => (currentSlide ? extractSlideRevealItems(currentSlide) : []),
    [currentSlide],
  );
  const totalRevealSteps =
    currentItem?.kind === 'quiz' ? currentItem.questions.length : revealItems.length;
  const scriptText = useMemo(() => getSceneSpeechScript(currentScene), [currentScene]);

  const postSync = useCallback((msg: PresenterSyncMessage) => {
    channelRef.current?.postMessage(msg);
  }, []);

  const clearInk = useCallback(() => {
    const canvas = inkCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    postSync({ type: 'INK_CLEAR' });
  }, [postSync]);

  const openAudienceWindow = useCallback(async () => {
    // Reuse existing open audience window so we NEVER spawn duplicate popups!
    if (audienceWinRef.current && !audienceWinRef.current.closed) {
      audienceWinRef.current.focus();
      return;
    }
    const url = `/present/${encodeURIComponent(channelKey)}`;
    let features =
      'popup=yes,width=1280,height=720,menubar=no,toolbar=no,location=no,status=no';
    try {
      const w = window as unknown as {
        getScreenDetails?: () => Promise<{
          screens?: Array<{
            isPrimary?: boolean;
            availLeft: number;
            availTop: number;
            availWidth: number;
            availHeight: number;
          }>;
        }>;
      };
      if (typeof w.getScreenDetails === 'function') {
        const details = await w.getScreenDetails();
        const ext = details.screens?.find((s) => !s.isPrimary);
        if (ext) {
          features = `popup=yes,left=${ext.availLeft},top=${ext.availTop},width=${ext.availWidth},height=${ext.availHeight},menubar=no,toolbar=no,location=no,status=no`;
        }
      }
    } catch {
      // Permission not granted or unsupported — fall back to standard popup dimensions
    }
    const win = window.open(url, `qisi_audience_${channelKey}`, features);
    if (win) {
      audienceWinRef.current = win;
      win.focus();
    }
  }, [channelKey]);

  const goNext = useCallback(() => {
    if (revealedCount < totalRevealSteps) {
      setRevealedCount((c) => Math.min(totalRevealSteps, c + 1));
      return;
    }
    setIndex((i) => Math.min(presentableScenes.length - 1, i + 1));
  }, [revealedCount, totalRevealSteps, presentableScenes.length]);

  const goPrev = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1));
  }, []);

  // Initialize mode & fullscreen / audience popup on open.
  // IMPORTANT: Only auto-open the external audience window when an extended 2nd display
  // (`screen.isExtended`) is actually attached; on a single-screen laptop, keep the
  // WPS Presenter Console cleanly in-place without slamming a popup window over the screen!
  useEffect(() => {
    if (!open) return;
    setViewMode(initialMode);
    setIndex(initialIndex);
    setRevealedCount(0);
    setTool('none');
    setElapsedSec(0);
    setTimerRunning(true);
    setAudienceConnected(false);

    if (initialMode === 'single') {
      const el = rootRef.current;
      if (el && el.requestFullscreen) el.requestFullscreen().catch(() => {});
    } else {
      const hasExtendedMonitor = Boolean(
        typeof window !== 'undefined' &&
          (window.screen as Screen & { isExtended?: boolean }).isExtended,
      );
      if (hasExtendedMonitor) {
        void openAudienceWindow();
      }
    }

    return () => {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [open, initialIndex, initialMode, openAudienceWindow]);

  // Setup BroadcastChannel for WPS Dual-Screen sync
  useEffect(() => {
    if (!open || viewMode !== 'presenter') return;
    const ch = createPresenterChannel(channelKey);
    if (!ch) return;
    channelRef.current = ch;

    const sendFullDeck = () => {
      ch.postMessage({
        type: 'SYNC_DECK',
        courseTitle: courseTitle || 'Qisi AI 备课课件',
        items: deckItems,
        index,
        revealedCount,
      } satisfies PresenterSyncMessage);
    };

    const onMsg = (ev: MessageEvent<PresenterSyncMessage>) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'AUDIENCE_READY') {
        setAudienceConnected(true);
        sendFullDeck();
      } else if (msg.type === 'AUDIENCE_NAV') {
        if (msg.delta > 0) goNext();
        else goPrev();
      }
    };
    ch.addEventListener('message', onMsg);
    sendFullDeck();

    return () => {
      ch.removeEventListener('message', onMsg);
      ch.close();
      channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, viewMode, channelKey]);

  // Sync page/reveal changes immediately to Audience Projector Window
  useEffect(() => {
    if (!open || viewMode !== 'presenter') return;
    postSync({ type: 'SYNC_STATE', index, revealedCount });
  }, [open, viewMode, index, revealedCount, postSync]);

  // Reset reveal & ink on slide change
  useEffect(() => {
    setRevealedCount(0);
    clearInk();
  }, [index, clearInk]);

  // Class timer ticker
  useEffect(() => {
    if (!open || !timerRunning) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [open, timerRunning]);

  const handleClose = useCallback(() => {
    postSync({ type: 'PRESENTER_CLOSED' });
    if (audienceWinRef.current && !audienceWinRef.current.closed) {
      audienceWinRef.current.close();
    }
    onClose();
  }, [postSync, onClose]);

  const bumpDock = useCallback(() => {
    setDockVisible(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => setDockVisible(false), 3200);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, goNext, goPrev, handleClose, clearInk]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool !== 'pen') return;
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(nx * canvas.width, ny * canvas.height);
    postSync({ type: 'INK_POINT', action: 'start', x: nx, y: ny, color: inkColor });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    bumpDock();
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    if (tool === 'laser') {
      const pos = { x: nx * 100, y: ny * 100 };
      setLaserPos(pos);
      postSync({ type: 'LASER', x: pos.x, y: pos.y });
    } else if (laserPos) {
      setLaserPos(null);
      postSync({ type: 'LASER', x: null, y: null });
    }
    if (tool !== 'pen' || !drawingRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(nx * canvas.width, ny * canvas.height);
    ctx.stroke();
    postSync({ type: 'INK_POINT', action: 'move', x: nx, y: ny, color: inkColor });
  };

  const handleCanvasPointerUp = () => {
    if (drawingRef.current) {
      drawingRef.current = false;
      postSync({ type: 'INK_POINT', action: 'end', x: 0, y: 0, color: inkColor });
    }
  };

  if (!open || !currentItem) return null;

  const slideStageCanvas = (
    <div
      className="relative aspect-video w-full overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/15"
      onClick={() => {
        if (tool === 'none') goNext();
      }}
    >
      {currentItem.kind === 'slide' ? (
        <>
          <SlideRendererProvider slide={currentItem.slide} classroomSizing>
            <SlideCanvas slide={currentItem.slide} canvasPercentage={100} />
          </SlideRendererProvider>

          {/* Step-by-Step Click-to-Reveal Answer Veils */}
          {revealItems.map((item, stepIdx) => {
            if (stepIdx < revealedCount) return null;
            const el = item.element;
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
                  left: `${(el.left / 1000) * 100}%`,
                  top: `${(el.top / 562.5) * 100}%`,
                  width: `${(('width' in el ? el.width : 300) / 1000) * 100}%`,
                  height: `${(('height' in el ? el.height : 90) / 562.5) * 100}%`,
                }}
                className="absolute z-20 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#0e7490]/60 bg-[#f0fdfa]/95 px-3 text-center text-[#0e7490] shadow-md backdrop-blur-md transition-all hover:bg-[#ccfbf1]"
              >
                <Eye className="size-4" />
                <span className="text-[12px] font-semibold">
                  点击或按空格揭示第 {stepIdx + 1} 步解析
                </span>
              </button>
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

      {/* Chalk / Highlighter Canvas Overlay */}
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
          postSync({ type: 'LASER', x: null, y: null });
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

      {/* Glowing Laser Dot */}
      {tool === 'laser' && laserPos ? (
        <div
          style={{ left: `${laserPos.x}%`, top: `${laserPos.y}%` }}
          className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
        >
          <span className="block size-4 rounded-full bg-red-500 shadow-[0_0_16px_6px_rgba(239,68,68,0.85)] ring-2 ring-white" />
        </div>
      ) : null}
    </div>
  );

  // ────────────────────── MODE 1: WPS DUAL-SCREEN PRESENTER CONSOLE ──────────────────────
  if (viewMode === 'presenter') {
    return (
      <div
        ref={rootRef}
        data-testid="qisi-wps-presenter-console"
        className="fixed inset-0 z-[120] flex flex-col bg-[#11161d] text-zinc-100 select-none"
      >
        {/* Top Presenter Header */}
        <header className="flex h-13 shrink-0 items-center justify-between border-b border-white/10 bg-[#161c25] px-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0e7490]/25 px-2.5 py-1 text-[12px] font-semibold text-cyan-300 ring-1 ring-cyan-500/35">
              <MonitorPlay className="size-3.5" />
              演讲者模式（WPS 双屏）
            </span>
            <span className="truncate text-[13.5px] font-medium text-zinc-200">
              {courseTitle || '备课课件'}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Audience Projector Status + Reopen */}
            <button
              type="button"
              onClick={() => void openAudienceWindow()}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium transition-colors',
                audienceConnected
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35 hover:bg-emerald-500/25'
                  : 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-400/35 hover:bg-cyan-500/25',
              )}
              title="连接教室投影仪/第二块屏幕时，点此打开独立纯净观众投屏窗（无提词稿），自动或拖至扩展屏全屏"
            >
              <ExternalLink className="size-3.5" />
              <span>{audienceConnected ? '观众投屏已同步' : '打开独立观众投屏窗'}</span>
            </button>

            {/* Class Timer */}
            <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1 font-mono text-[12.5px] text-zinc-200">
              <Clock className="size-3.5 text-cyan-400" />
              <span>{formatTimer(elapsedSec)}</span>
              <button
                type="button"
                onClick={() => setTimerRunning((v) => !v)}
                className="ml-1 rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                title={timerRunning ? '暂停计时' : '继续计时'}
              >
                {timerRunning ? <Pause className="size-3" /> : <Play className="size-3" />}
              </button>
              <button
                type="button"
                onClick={() => setElapsedSec(0)}
                className="rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                title="重置计时"
              >
                <RotateCcw className="size-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                postSync({ type: 'PRESENTER_CLOSED' });
                setViewMode('single');
                if (rootRef.current?.requestFullscreen) {
                  rootRef.current.requestFullscreen().catch(() => {});
                }
              }}
              className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[12px] text-zinc-300 hover:bg-white/10"
            >
              <Monitor className="size-3.5" />
              单屏全屏
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[12px] font-medium text-white hover:bg-red-500/35"
            >
              <X className="size-3.5" />
              退出授课
            </button>
          </div>
        </header>

        {/* Main WPS Split Console */}
        <div className="grid flex-1 min-h-0 grid-cols-1 gap-4 p-4 lg:grid-cols-[1.48fr_1fr]">
          {/* Left: Current Live Mirrored Slide */}
          <div className="flex flex-col min-h-0 gap-3">
            <div className="flex items-center justify-between text-[12px] text-zinc-400">
              <span>
                当前画面（第 {index + 1} / {presentableScenes.length} 页 · {currentScene?.title || ''}）
              </span>
              <span className="text-cyan-400/90">
                {audienceConnected
                  ? '画笔 / 激光笔 / 揭示答案已实时镜像到观众大屏'
                  : '如需外接投影双屏，点击右上角「打开独立观众投屏窗」'}
              </span>
            </div>
            <div className="flex flex-1 min-h-0 items-center justify-center">
              {slideStageCanvas}
            </div>
          </div>

          {/* Right: Next Slide Preview + Private Large-Font Teacher Teleprompter */}
          <div className="flex flex-col min-h-0 gap-3.5">
            {/* Next Slide Card */}
            <div className="shrink-0 rounded-2xl border border-white/10 bg-[#18202b] p-3">
              <div className="mb-2 flex items-center justify-between text-[11.5px] text-zinc-400">
                <span>下一页预告</span>
                <span className="truncate max-w-[200px] text-zinc-300">
                  {presentableScenes[index + 1]?.title || '已是最后一页'}
                </span>
              </div>
              {nextItem ? (
                <div className="relative aspect-video w-full max-w-[300px] mx-auto overflow-hidden rounded-lg bg-black ring-1 ring-white/10 pointer-events-none">
                  {nextItem.kind === 'slide' ? (
                    <SlideRendererProvider slide={nextItem.slide} classroomSizing>
                      <SlideCanvas slide={nextItem.slide} canvasPercentage={100} />
                    </SlideRendererProvider>
                  ) : (
                    <QuizSlideView
                      title={nextItem.title}
                      questions={nextItem.questions}
                      compact
                    />
                  )}
                </div>
              ) : (
                <div className="flex h-[120px] items-center justify-center rounded-lg border border-dashed border-white/15 text-[12.5px] text-zinc-500">
                  本课最后一页 · 讲完即可下课总结
                </div>
              )}
            </div>

            {/* Private Teleprompter Card */}
            <div className="flex flex-1 min-h-0 flex-col rounded-2xl border border-cyan-500/25 bg-[#161f2a] p-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <Lock className="size-3" />
                    仅教师可见 · 投屏隐藏
                  </span>
                  <span className="text-[13px] font-semibold text-zinc-100">本页逐字提词稿</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setNotesFontSize((s) => Math.max(13, s - 2))}
                    className="rounded-md border border-white/15 px-2 py-0.5 text-[11.5px] hover:bg-white/10"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotesFontSize((s) => Math.min(28, s + 2))}
                    className="rounded-md border border-white/15 px-2 py-0.5 text-[11.5px] hover:bg-white/10"
                  >
                    A+
                  </button>
                </div>
              </div>
              <div
                style={{ fontSize: `${notesFontSize}px` }}
                className="mt-3 flex-1 overflow-y-auto whitespace-pre-wrap leading-relaxed text-zinc-100/95"
              >
                {scriptText || '本页暂无逐字授课稿，可结合左侧幻灯片要点自由展开讲解。'}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Presenter Control Bar */}
        <footer className="flex h-14 shrink-0 items-center justify-center gap-2 border-t border-white/10 bg-[#161c25] px-4 text-[12.5px]">
          <button
            type="button"
            disabled={index === 0}
            onClick={goPrev}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 hover:bg-white/10 disabled:opacity-35"
          >
            <ChevronLeft className="size-4" />
            上一页
          </button>
          <span className="min-w-[76px] text-center font-mono text-[13px] text-zinc-200">
            {index + 1} / {presentableScenes.length}
          </span>
          <button
            type="button"
            disabled={index >= presentableScenes.length - 1 && revealedCount >= totalRevealSteps}
            onClick={goNext}
            className="inline-flex items-center gap-1 rounded-full bg-[#0e7490] px-4 py-1.5 font-medium text-white hover:bg-[#0c637a] disabled:opacity-35"
          >
            {revealedCount < totalRevealSteps
              ? currentItem.kind === 'quiz'
                ? '揭示答案'
                : '揭示解析'
              : '下一页'}
            <ChevronRight className="size-4" />
          </button>

          <span className="mx-2 h-5 w-px bg-white/15" />

          <button
            type="button"
            onClick={() => setTool((t) => (t === 'laser' ? 'none' : 'laser'))}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition-colors',
              tool === 'laser' ? 'bg-red-500/25 text-red-300 ring-1 ring-red-400/50' : 'hover:bg-white/10 text-zinc-300',
            )}
          >
            <Pointer className="size-3.5" />
            激光笔 (L)
          </button>

          <button
            type="button"
            onClick={() => setTool((t) => (t === 'pen' ? 'none' : 'pen'))}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition-colors',
              tool === 'pen' ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50' : 'hover:bg-white/10 text-zinc-300',
            )}
          >
            <PenTool className="size-3.5" />
            镜像画笔 (P)
          </button>

          {tool === 'pen' ? (
            <div className="flex items-center gap-1.5 px-1">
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
                title="擦除双屏笔迹 (C)"
                className="ml-1 rounded-full p-1 text-zinc-300 hover:bg-white/10"
              >
                <Eraser className="size-4" />
              </button>
            </div>
          ) : null}

          {totalRevealSteps > 0 ? (
            <>
              <span className="mx-1 h-5 w-px bg-white/15" />
              {revealedCount < totalRevealSteps ? (
                <button
                  type="button"
                  onClick={() => setRevealedCount((c) => Math.min(totalRevealSteps, c + 1))}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1.5 text-emerald-300 hover:bg-emerald-500/30"
                >
                  <Eye className="size-3.5" />
                  {currentItem.kind === 'quiz'
                    ? `揭示第 ${revealedCount + 1}/${totalRevealSteps} 题答案`
                    : `揭示第 ${revealedCount + 1}/${totalRevealSteps} 步`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setRevealedCount(0)}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-zinc-300 hover:bg-white/10"
                >
                  <RotateCcw className="size-3.5" />
                  重遮答案
                </button>
              )}
            </>
          ) : null}
        </footer>
      </div>
    );
  }

  // ────────────────────── MODE 2: SINGLE-SCREEN PURE FULLSCREEN (NO TELEPROMPTER LEAK) ──────────────────────
  return (
    <div
      ref={rootRef}
      data-testid="qisi-classroom-fullscreen"
      onMouseMove={bumpDock}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-black text-white select-none p-3"
    >
      <div style={{ width: 'min(100vw - 24px, calc((100vh - 24px) * 16 / 9))' }}>
        {slideStageCanvas}
      </div>

      {/* Auto-Hiding Pure Floating Dock (no teleprompter button to guarantee zero leak on single screen) */}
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
          <button
            type="button"
            disabled={index === 0}
            onClick={goPrev}
            className="rounded-full p-1.5 hover:bg-white/10 disabled:opacity-35"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-[66px] text-center font-mono text-[12px] text-zinc-200">
            {index + 1} / {presentableScenes.length}
          </span>
          <button
            type="button"
            disabled={index >= presentableScenes.length - 1 && revealedCount >= totalRevealSteps}
            onClick={goNext}
            className="rounded-full p-1.5 hover:bg-white/10 disabled:opacity-35"
          >
            <ChevronRight className="size-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-white/15" />

          <button
            type="button"
            onClick={() => setTool((t) => (t === 'laser' ? 'none' : 'laser'))}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1',
              tool === 'laser' ? 'bg-red-500/25 text-red-300' : 'hover:bg-white/10 text-zinc-300',
            )}
          >
            <Pointer className="size-3.5" />
            激光笔
          </button>

          <button
            type="button"
            onClick={() => setTool((t) => (t === 'pen' ? 'none' : 'pen'))}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1',
              tool === 'pen' ? 'bg-amber-500/25 text-amber-200' : 'hover:bg-white/10 text-zinc-300',
            )}
          >
            <PenTool className="size-3.5" />
            画笔
          </button>

          {tool === 'pen' ? (
            <button
              type="button"
              onClick={clearInk}
              className="rounded-full p-1 text-zinc-300 hover:bg-white/10"
              title="擦除笔迹"
            >
              <Eraser className="size-3.5" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              if (document.fullscreenElement && document.exitFullscreen) {
                document.exitFullscreen().catch(() => {});
              }
              setViewMode('presenter');
              const hasExtendedMonitor = Boolean(
                typeof window !== 'undefined' &&
                  (window.screen as Screen & { isExtended?: boolean }).isExtended,
              );
              if (hasExtendedMonitor) {
                void openAudienceWindow();
              }
            }}
            className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#0e7490]/30 px-2.5 py-1 text-cyan-200 hover:bg-[#0e7490]/50"
          >
            <MonitorPlay className="size-3.5" />
            切换演讲者视图
          </button>

          <button
            type="button"
            onClick={handleClose}
            className="ml-1 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-zinc-200 hover:bg-red-500/35"
          >
            <X className="size-3.5" />
            退出
          </button>
        </div>
      </div>
    </div>
  );
}
