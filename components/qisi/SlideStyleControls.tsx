'use client';

import { useState } from 'react';
import { Check, Palette, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import {
  SLIDE_VISUAL_THEMES,
  SLIDE_VISUAL_THEME_LIST,
  restyleSlideWithTheme,
  type SlideVisualThemeId,
  type SlideVisualThemePreference,
} from '@openmaic/generation/browser';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useStageStore } from '@/lib/store';
import { cn } from '@/lib/utils';

export function buildSlideStylePromptPrefix(pref: SlideVisualThemePreference): string {
  if (!pref || pref === 'auto') return '';
  const theme = SLIDE_VISUAL_THEMES[pref];
  if (!theme) return '';
  return `【课件视觉风格：${theme.name}（${theme.description}；画布底色 ${theme.canvasBg}，主辅色 ${theme.primary}/${theme.secondary}/${theme.accent}，标题字体 ${theme.titleFont}，正文字体 ${theme.bodyFont}，卡片圆角 ${theme.cardRadius}px${theme.enableMascot ? '，小学提示模块使用小思贴纸+圆角对话气泡' : ''}）】\n`;
}

export function SlideStyleChip({
  value,
  onChange,
  disabled,
  compact = false,
  testId = 'qisi-slide-style-chip',
}: {
  value: SlideVisualThemePreference;
  onChange: (next: SlideVisualThemePreference) => void;
  disabled?: boolean;
  compact?: boolean;
  testId?: string;
}) {
  const activeTheme = value === 'auto' ? null : SLIDE_VISUAL_THEMES[value];

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid={testId}
          disabled={disabled}
          title="选择课件视觉风格（默认按学段自动适配）"
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border text-[12px] font-medium transition-colors disabled:opacity-50',
            compact ? 'h-8 px-2.5' : 'h-7 px-2.5',
            activeTheme
              ? 'border-amber-400/60 bg-amber-50/90 text-amber-900 hover:bg-amber-100/80 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200'
              : 'border-border/70 bg-background/80 text-muted-foreground hover:border-foreground/25 hover:text-foreground',
          )}
        >
          {activeTheme ? (
            <span className="inline-flex items-center -space-x-1">
              {activeTheme.previewSwatches.slice(1, 3).map((hex) => (
                <span
                  key={hex}
                  className="size-2.5 rounded-full ring-1 ring-white dark:ring-zinc-900"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </span>
          ) : (
            <Palette className="size-3.5 text-[#0e7490] dark:text-cyan-400" />
          )}
          <span className="max-w-[88px] truncate">
            {activeTheme ? activeTheme.shortName : '风格·自动'}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={8} className="w-[272px] p-1.5">
        <DropdownMenuLabel className="px-2 py-1 text-[11px] font-semibold text-muted-foreground">
          课件视觉风格（默认按学段自动匹配）
        </DropdownMenuLabel>
        <DropdownMenuItem
          onSelect={() => onChange('auto')}
          className={cn(
            'cursor-pointer items-start gap-2.5 rounded-md px-2 py-2',
            value === 'auto' && 'bg-cyan-50/80 dark:bg-cyan-900/20',
          )}
        >
          <Sparkles className="mt-0.5 size-4 shrink-0 text-[#0e7490] dark:text-cyan-400" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-[12.5px] font-medium">
              <span>自动按学段适配</span>
              {value === 'auto' ? <Check className="size-3.5 text-[#0e7490]" /> : null}
            </div>
            <p className="text-[11px] leading-snug text-muted-foreground">
              小学童趣绘本 · 初中薄荷手账 · 高中柔和质感
            </p>
          </div>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {SLIDE_VISUAL_THEME_LIST.map((theme) => {
          const selected = value === theme.id;
          return (
            <DropdownMenuItem
              key={theme.id}
              data-testid={`qisi-style-opt-${theme.id}`}
              onSelect={() => onChange(theme.id)}
              className={cn(
                'cursor-pointer items-start gap-2.5 rounded-md px-2 py-2',
                selected && 'bg-amber-50/80 dark:bg-amber-900/20',
              )}
            >
              <div className="mt-0.5 flex shrink-0 items-center -space-x-1">
                {theme.previewSwatches.map((hex) => (
                  <span
                    key={hex}
                    className="size-3.5 rounded-full border border-black/10 shadow-2xs"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1 text-[12.5px] font-medium">
                  <span>{theme.name}</span>
                  <span className="text-[10.5px] font-normal text-muted-foreground">
                    {theme.audience}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                  {theme.description}
                </p>
              </div>
              {selected ? <Check className="mt-0.5 size-3.5 shrink-0 text-amber-600" /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * One-click existing courseware restyler (`✨ 主题换肤`) rendered in the stage
 * header controls. Re-themes all slide scenes in-place (canvas, rounded cards,
 * soft warm shadows, palette, bundled Chinese fonts) while keeping 100% of
 * teaching text, LaTeX formulas, stickers, and verbatim teacher scripts intact.
 */
export function StageThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const scenes = useStageStore((s) => s.scenes);
  const updateScene = useStageStore((s) => s.updateScene);
  const generatingOutlines = useStageStore((s) => s.generatingOutlines);
  const [activeThemeId, setActiveThemeId] = useState<SlideVisualThemeId | null>(null);

  const slideScenes = scenes.filter((scene) => scene.type === 'slide');
  if (slideScenes.length === 0) return null;

  const isGenerating = generatingOutlines.length > 0;

  const handleApplyTheme = (themeId: SlideVisualThemeId) => {
    const theme = SLIDE_VISUAL_THEMES[themeId];
    if (!theme) return;
    let updatedCount = 0;

    for (const scene of slideScenes) {
      if (scene.content.type !== 'slide' || !scene.content.canvas) continue;
      const canvas = scene.content.canvas;
      const restyled = restyleSlideWithTheme(
        {
          background: canvas.background,
          elements: canvas.elements,
        },
        themeId,
      );
      updateScene(scene.id, {
        content: {
          ...scene.content,
          canvas: {
            ...canvas,
            background: restyled.background,
            elements: restyled.elements,
          },
        },
      });
      updatedCount += 1;
    }

    if (updatedCount > 0) {
      setActiveThemeId(themeId);
      toast.success(
        `已将全套 ${updatedCount} 页课件一键切换为「${theme.name}」风格（正文与逐字稿完整保留）`,
      );
    }
  };

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid="stage-theme-restyle-btn"
          disabled={isGenerating}
          title="一键切换全套课件视觉风格（奶油童趣 / 暖阳绘本 / 薄荷手账等）"
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full border text-[12.5px] font-medium transition-all disabled:opacity-50',
            compact
              ? 'h-8 px-2.5 bg-amber-50/80 border-amber-200/80 text-amber-800 hover:bg-amber-100/80 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-200'
              : 'h-9 px-3 bg-white/80 border-amber-200/80 text-amber-800 shadow-sm hover:bg-amber-50 dark:bg-gray-800/80 dark:border-amber-500/30 dark:text-amber-200',
          )}
        >
          <Sparkles className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
          <span className="hidden md:inline whitespace-nowrap">
            {activeThemeId ? SLIDE_VISUAL_THEMES[activeThemeId].shortName : '主题换肤'}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[280px] p-1.5">
        <DropdownMenuLabel className="px-2 py-1 text-[11px] font-semibold text-muted-foreground">
          一键柔化换肤（保留全部文字、公式与逐字稿）
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {SLIDE_VISUAL_THEME_LIST.map((theme) => {
          const isActive = activeThemeId === theme.id;
          return (
            <DropdownMenuItem
              key={theme.id}
              data-testid={`stage-restyle-opt-${theme.id}`}
              onSelect={() => handleApplyTheme(theme.id)}
              className={cn(
                'cursor-pointer items-start gap-2.5 rounded-md px-2 py-2',
                isActive && 'bg-amber-50/90 dark:bg-amber-900/25',
              )}
            >
              <div className="mt-0.5 flex shrink-0 items-center -space-x-1">
                {theme.previewSwatches.map((hex) => (
                  <span
                    key={hex}
                    className="size-3.5 rounded-full border border-black/10 shadow-2xs"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1 text-[12.5px] font-medium">
                  <span>{theme.name}</span>
                  <span className="text-[10.5px] font-normal text-muted-foreground">
                    {theme.audience}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                  {theme.description}
                </p>
              </div>
              {isActive ? <Check className="mt-0.5 size-3.5 shrink-0 text-amber-600" /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
