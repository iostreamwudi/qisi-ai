'use client';

/**
 * Qisi AI Courseware Production Toolbar (`header-controls.tsx`):
 *  - 🛠️ 单页急救 (`✨ 重画本页` / `✂️ 精简字数` / `📐 换一套版式`)
 *  - ➕ 随时插入例题页 (拍照/上传/Ctrl+V 截图 OCR → 典例精讲 + 分步揭示答案)
 *  - 🗺️ 内置教具/地图抽屉 (世界地图 / 标准中国地图 / 6 类可调参理科 SVG)
 *  - ▶ 全屏上课放映模式 (激光笔 / 板书画笔 / 答案分步揭示 / 教师提词稿)
 *  - 全局 Ctrl+V 截图直贴当前幻灯片画布
 */

import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  LayoutGrid,
  Loader2,
  MapPin,
  Play,
  PlusCircle,
  Scissors,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PPTImageElement, Slide } from '@openmaic/dsl';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useStageStore } from '@/lib/store';
import type { Scene, SlideContent } from '@/lib/types/stage';
import { useTeacherProfile } from '@/components/qisi/TeacherProfileDialog';
import { SubjectAssetDrawer } from '@/components/qisi/SubjectAssetDrawer';
import { ClassroomFullscreenPlayer } from '@/components/qisi/ClassroomFullscreenPlayer';
import { cn } from '@/lib/utils';

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

function measureImage(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 400, height: img.naturalHeight || 300 });
    img.onerror = () => resolve({ width: 400, height: 300 });
    img.src = dataUrl;
  });
}

export function SlideProductionToolbar({ compact = false }: { readonly compact?: boolean }) {
  const stage = useStageStore((s) => s.stage);
  const scenes = useStageStore((s) => s.scenes);
  const currentSceneId = useStageStore((s) => s.currentSceneId);
  const currentScene = useStageStore((s) => s.getCurrentScene());
  const updateScene = useStageStore((s) => s.updateScene);
  const insertSceneAfter = useStageStore((s) => s.insertSceneAfter);
  const setCurrentSceneId = useStageStore((s) => s.setCurrentSceneId);
  const generatingOutlines = useStageStore((s) => s.generatingOutlines);
  const { profile } = useTeacherProfile();

  const [rescuing, setRescuing] = useState(false);
  const [assetDrawerOpen, setAssetDrawerOpen] = useState(false);
  const [questionDialogOpen, setQuestionDialogOpen] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  // Insert-Question Dialog State
  const [qText, setQText] = useState('');
  const [qImgUrl, setQImgUrl] = useState('');
  const [qAttachOrig, setQAttachOrig] = useState(true);
  const [insertingQ, setInsertingQ] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const slideScenes = scenes.filter((s) => s.content.type === 'slide');
  const isSlideActive = Boolean(currentScene && currentScene.content.type === 'slide');
  const isGenerating = generatingOutlines.length > 0;

  // Direct Canvas Ctrl+V Image Paste (works whenever viewing/editing a slide, outside inputs/dialogs)
  useEffect(() => {
    if (!isSlideActive || questionDialogOpen || assetDrawerOpen || fullscreenOpen) return;
    const onPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          e.preventDefault();
          try {
            const dataUrl = await fileToDataUrl(file);
            const dims = await measureImage(dataUrl);
            const maxW = 420;
            const maxH = 300;
            const ratio = Math.min(maxW / dims.width, maxH / dims.height, 1);
            const w = Math.max(120, Math.round(dims.width * ratio));
            const h = Math.max(90, Math.round(dims.height * ratio));
            const st = useStageStore.getState();
            const cur = st.getCurrentScene();
            if (!cur || cur.content.type !== 'slide') return;
            const content = cur.content as SlideContent;
            const newImg: PPTImageElement = {
              id: `qisi_paste_${Date.now().toString(36)}`,
              type: 'image',
              src: dataUrl,
              left: Math.round((1000 - w) / 2),
              top: Math.round((562.5 - h) / 2),
              width: w,
              height: h,
              rotate: 0,
              fixedRatio: true,
            };
            st.updateScene(cur.id, {
              content: {
                ...content,
                canvas: {
                  ...content.canvas,
                  elements: [...content.canvas.elements, newImg],
                },
              },
            });
            toast.success('已将剪贴板图片直接贴入当前幻灯片（可拖动调整大小与位置）');
          } catch {
            toast.error('粘贴图片失败，请重试');
          }
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isSlideActive, questionDialogOpen, assetDrawerOpen, fullscreenOpen]);

  if (slideScenes.length === 0) return null;

  const handleRescue = async (mode: 'redraw' | 'shorten' | 'relayout') => {
    if (!currentScene || currentScene.content.type !== 'slide' || rescuing) return;
    setRescuing(true);
    const label = mode === 'shorten' ? '精简本页字数' : mode === 'relayout' ? '切换黄金版式' : '重画本页';
    const toastId = toast.loading(`正在 AI ${label}…`);
    try {
      const content = currentScene.content as SlideContent;
      const res = await fetch(`/api/stages/${encodeURIComponent(stage?.id || 'local')}/rescue-slide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          slideTitle: currentScene.title,
          currentSlide: content.canvas,
          gradeLevel: profile.gradeLevel,
          subject: profile.subject,
        }),
      });
      const data = (await res.json()) as { slide?: Slide; blueprintName?: string; error?: string };
      if (!res.ok || !data.slide) {
        throw new Error(data.error || `${label}失败`);
      }
      updateScene(currentScene.id, {
        content: { ...content, canvas: data.slide },
      });
      toast.success(
        data.blueprintName ? `已切换为「${data.blueprintName}」版式` : `已完成「${label}」`,
        { id: toastId },
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `${label}失败`, { id: toastId });
    } finally {
      setRescuing(false);
    }
  };

  const handleInsertQuestionSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (insertingQ) return;
    if (!qText.trim() && !qImgUrl) {
      toast.error('请上传/粘贴例题截图，或输入题目文字');
      return;
    }
    setInsertingQ(true);
    const toastId = toast.loading('正在识别原题并生成典例精讲页（含点击揭示答案）…');
    try {
      const curSlide =
        currentScene && currentScene.content.type === 'slide'
          ? (currentScene.content as SlideContent).canvas
          : undefined;
      const res = await fetch(`/api/stages/${encodeURIComponent(stage?.id || 'local')}/rescue-slide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'insert_question',
          questionText: qText.trim(),
          imageDataUrl: qImgUrl || undefined,
          attachOriginalImage: qAttachOrig,
          currentSlide: curSlide,
          gradeLevel: profile.gradeLevel,
          subject: profile.subject,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        slide?: Slide;
        teacherScript?: string;
        error?: string;
      };
      if (!res.ok || !data.slide) {
        throw new Error(data.error || '生成例题页失败');
      }

      const anchor = currentScene ?? slideScenes[slideScenes.length - 1];
      const newSceneId = `scene_q_${Date.now().toString(36)}`;
      const now = Date.now();
      const newScene: Scene = {
        id: newSceneId,
        stageId: anchor.stageId,
        type: 'slide',
        title: data.title || '随堂典例精讲',
        order: (anchor.order ?? 1) + 1,
        content: {
          type: 'slide',
          canvas: data.slide,
        },
        actions: data.teacherScript
          ? [
              {
                id: `act_sp_${now}`,
                type: 'speech',
                text: data.teacherScript,
              },
            ]
          : [],
        createdAt: now,
        updatedAt: now,
      };
      insertSceneAfter(anchor.id, newScene);
      setCurrentSceneId(newSceneId);
      setQuestionDialogOpen(false);
      setQText('');
      setQImgUrl('');
      toast.success('已插入典例精讲页！全屏上课时解析将自动隐藏，点击或按空格分步揭示。', {
        id: toastId,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '生成例题页失败', { id: toastId });
    } finally {
      setInsertingQ(false);
    }
  };

  const btnBase = cn(
    'inline-flex shrink-0 items-center gap-1 rounded-full border text-[12px] font-medium transition-colors disabled:opacity-50',
    compact ? 'h-8 px-2.5' : 'h-8 px-2.5',
    'border-border/80 bg-white/80 text-foreground hover:border-[#0e7490]/50 hover:bg-[#0e7490]/[0.07] hover:text-[#0e7490] dark:bg-zinc-800/80 dark:hover:text-cyan-300',
  );

  return (
    <div className="flex shrink-0 items-center gap-1">
      {/* 1. Single-Slide Quick Rescue Dropdown */}
      {isSlideActive ? (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-testid="qisi-slide-rescue-btn"
              disabled={isGenerating || rescuing}
              title="当前页不满意？一键 AI 重画、精简字数或换一套黄金版式"
              className={btnBase}
            >
              {rescuing ? (
                <Loader2 className="size-3.5 animate-spin text-[#0e7490]" />
              ) : (
                <Wand2 className="size-3.5 text-[#0e7490] dark:text-cyan-400" />
              )}
              <span className="hidden lg:inline">急救本页</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="w-[220px]">
            <DropdownMenuLabel className="text-[11px] text-muted-foreground">
              单页快速急救（只改当前页）
            </DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => void handleRescue('redraw')} className="gap-2 cursor-pointer">
              <Sparkles className="size-3.5 text-amber-500" />
              <div>
                <div className="text-[12.5px] font-medium">重画本页</div>
                <div className="text-[11px] text-muted-foreground">保留核心内容与配图，重排视觉</div>
              </div>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void handleRescue('shorten')} className="gap-2 cursor-pointer">
              <Scissors className="size-3.5 text-emerald-600" />
              <div>
                <div className="text-[12.5px] font-medium">精简字数</div>
                <div className="text-[11px] text-muted-foreground">压缩 40% 冗余文字，增大留白</div>
              </div>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void handleRescue('relayout')} className="gap-2 cursor-pointer">
              <LayoutGrid className="size-3.5 text-[#0e7490]" />
              <div>
                <div className="text-[12.5px] font-medium">换一套黄金版式</div>
                <div className="text-[11px] text-muted-foreground">切换 10 套 K12 教学骨架不撞版</div>
              </div>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}

      {/* 2. Anytime Insert Question Slide */}
      <button
        type="button"
        data-testid="qisi-insert-question-btn"
        disabled={isGenerating}
        onClick={() => setQuestionDialogOpen(true)}
        title="拍照、粘贴截图或输入原题，随时插入一页带「点击揭示答案」的典例精讲页"
        className={btnBase}
      >
        <PlusCircle className="size-3.5 text-amber-600 dark:text-amber-400" />
        <span className="hidden xl:inline">插例题页</span>
      </button>

      {/* 3. Built-in Vector Maps & Parameterized STEM Asset Drawer */}
      {isSlideActive ? (
        <button
          type="button"
          data-testid="qisi-subject-assets-btn"
          disabled={isGenerating}
          onClick={() => setAssetDrawerOpen(true)}
          title="插入或调参内置矢量世界地图、标准中国地图及 6 类理科 SVG 教具"
          className={btnBase}
        >
          <MapPin className="size-3.5 text-emerald-600 dark:text-emerald-400" />
          <span className="hidden lg:inline">教具/地图</span>
        </button>
      ) : null}

      {/* 4. Clean Classroom Fullscreen Mode */}
      <button
        type="button"
        data-testid="qisi-fullscreen-present-btn"
        onClick={() => setFullscreenOpen(true)}
        title="进入干净全屏上课模式（支持翻页笔、激光笔、临时画笔、点击揭示解析与提词稿）"
        className={cn(
          'inline-flex shrink-0 items-center gap-1 rounded-full px-3 text-[12px] font-semibold text-white transition-colors',
          compact ? 'h-8' : 'h-8',
          'bg-[#0e7490] hover:bg-[#0c637a] shadow-2xs',
        )}
      >
        <Play className="size-3.5 fill-current" />
        <span>全屏上课</span>
      </button>

      {/* Subject Asset Drawer */}
      <SubjectAssetDrawer open={assetDrawerOpen} onOpenChange={setAssetDrawerOpen} />

      {/* Classroom Fullscreen Presentation Player */}
      <ClassroomFullscreenPlayer
        open={fullscreenOpen}
        onClose={() => setFullscreenOpen(false)}
        scenes={scenes}
        initialSceneId={currentSceneId}
        courseTitle={stage?.name}
      />

      {/* Insert Question Slide Dialog */}
      <Dialog open={questionDialogOpen} onOpenChange={setQuestionDialogOpen}>
        <DialogContent
          className="max-w-[540px] p-6"
          onPaste={async (e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of Array.from(items)) {
              if (item.type.startsWith('image/')) {
                const file = item.getAsFile();
                if (!file) continue;
                e.preventDefault();
                setQImgUrl(await fileToDataUrl(file));
                toast.success('已粘贴题目截图，AI 将自动识别题干与公式');
                break;
              }
            }
          }}
        >
          <DialogTitle className="flex items-center gap-2 text-[16.5px] font-semibold">
            <Camera className="size-4 text-[#0e7490]" />
            拍照 / 贴图插入随堂例题页
          </DialogTitle>
          <DialogDescription className="text-[12.5px]">
            直接按 <kbd className="rounded border px-1 py-0.5 text-[11px]">Ctrl+V</kbd> 粘贴题库/奥赛题截图、上传照片，或粘贴题目文字。系统将自动识别原题并在当前页后插入一页「典例精讲」（解析默认支持点击分步揭示）。
          </DialogDescription>

          <form onSubmit={(e) => void handleInsertQuestionSlide(e)} className="mt-3 space-y-3.5">
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setQImgUrl(await fileToDataUrl(f));
                  e.target.value = '';
                }}
              />
              {qImgUrl ? (
                <div className="relative rounded-xl border border-border bg-muted/30 p-2">
                  <img
                    src={qImgUrl}
                    alt="题目截图预览"
                    className="max-h-[160px] mx-auto rounded-lg object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setQImgUrl('')}
                    className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
                  >
                    <X className="size-3.5" />
                  </button>
                  <label className="mt-2 flex items-center gap-1.5 text-[12px] text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={qAttachOrig}
                      onChange={(e) => setQAttachOrig(e.target.checked)}
                    />
                    <span>同时将原题配图附在题干卡右侧（适合含几何/物理图的题目）</span>
                  </label>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#0e7490]/45 bg-[#0e7490]/[0.04] py-4 text-[13px] font-medium text-[#0e7490] hover:bg-[#0e7490]/[0.08]"
                >
                  <Upload className="size-4" />
                  上传题目照片 / 或直接按 Ctrl+V 粘贴截图
                </button>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-medium text-foreground">
                题目文字或补充要求（传图时选填）
              </label>
              <textarea
                rows={4}
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                placeholder="如：已知正方体木块重 20N，边长 10cm，放在面积 1m² 水平桌面中央，求木块对桌面的压强…"
                className="w-full rounded-xl border border-border bg-background p-3 text-[13px] outline-none focus:border-[#0e7490]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuestionDialogOpen(false)}
                className="h-9 rounded-lg border border-border px-4 text-[13px] hover:bg-muted"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={insertingQ}
                data-testid="qisi-insert-question-submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0e7490] px-4 text-[13px] font-medium text-white hover:bg-[#0c637a] disabled:opacity-50"
              >
                {insertingQ ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                识别并插入典例精讲页
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
