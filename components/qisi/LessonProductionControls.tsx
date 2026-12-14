'use client';

import { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  FileText,
  GraduationCap,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  CLASS_DIFFICULTY_LIST,
  CLASS_DIFFICULTY_SPECS,
  WORD_TEMPLATE_OPTIONS,
  type ClassDifficultyId,
  type SchoolDocxTemplate,
  type WordExportTemplateId,
} from '@/lib/qisi/k12-production-specs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export function buildClassDifficultyPromptPrefix(difficulty: ClassDifficultyId): string {
  if (!difficulty || difficulty === 'standard') return '';
  const spec = CLASS_DIFFICULTY_SPECS[difficulty];
  return `${spec.promptDirective}\n`;
}

/**
 * Lightweight 4-tier Class Difficulty selector chip (`基础 / 平行 / 培优 / 奥赛`).
 */
export function ClassDifficultyChip({
  value,
  onChange,
  disabled,
  compact = false,
  testId = 'qisi-class-difficulty-chip',
}: {
  value: ClassDifficultyId;
  onChange: (next: ClassDifficultyId) => void;
  disabled?: boolean;
  compact?: boolean;
  testId?: string;
}) {
  const active = CLASS_DIFFICULTY_SPECS[value] ?? CLASS_DIFFICULTY_SPECS.standard;
  const isCustom = value !== 'standard';

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid={testId}
          disabled={disabled}
          title={`当前授课班型难度：${active.label}（${active.summary}）`}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border text-[12px] font-medium transition-colors disabled:opacity-50',
            compact ? 'h-8 px-2.5' : 'h-7 px-2.5',
            isCustom
              ? 'border-indigo-400/60 bg-indigo-50/90 text-indigo-800 hover:bg-indigo-100/80 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200'
              : 'border-border/70 bg-background/80 text-muted-foreground hover:border-foreground/25 hover:text-foreground',
          )}
        >
          <GraduationCap className="size-3.5 shrink-0 text-[#0e7490] dark:text-cyan-400" />
          <span className="max-w-[78px] truncate">
            {active.emoji} {active.shortLabel}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={8} className="w-[276px] p-1.5">
        <DropdownMenuLabel className="px-2 py-1 text-[11px] font-semibold text-muted-foreground">
          选择授课班型与教学难度梯度
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {CLASS_DIFFICULTY_LIST.map((spec) => {
          const selected = value === spec.id;
          return (
            <DropdownMenuItem
              key={spec.id}
              data-testid={`qisi-difficulty-opt-${spec.id}`}
              onSelect={() => onChange(spec.id)}
              className={cn(
                'cursor-pointer items-start gap-2.5 rounded-md px-2 py-2',
                selected && 'bg-indigo-50/80 dark:bg-indigo-900/25',
              )}
            >
              <span className="mt-0.5 text-[15px] leading-none">{spec.emoji}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1 text-[12.5px] font-medium">
                  <span>{spec.label}</span>
                  <span className="text-[10.5px] font-normal text-muted-foreground">
                    {spec.audience}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                  {spec.summary}
                </p>
              </div>
              {selected ? <Check className="mt-0.5 size-3.5 shrink-0 text-indigo-600" /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Production Word Export dropdown offering 3 built-in templates (with native OMML
 * math equations) + uploading & cloning the teacher's own school `.docx` template.
 */
export function WordExportMenu({
  schoolTemplate,
  exporting,
  onExport,
  onSchoolTemplateUpdated,
}: {
  schoolTemplate?: SchoolDocxTemplate | null;
  exporting?: boolean;
  onExport: (templateId: WordExportTemplateId) => void;
  onSchoolTemplateUpdated?: (template: SchoolDocxTemplate | null) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleUploadTemplate = async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/lesson-prep/parse-template', {
        method: 'POST',
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as {
        template?: SchoolDocxTemplate;
        error?: string;
      };
      if (!res.ok || !data.template) {
        throw new Error(data.error || '解析本校 Word 模板失败');
      }
      onSchoolTemplateUpdated?.(data.template);
      toast.success(
        `已克隆本校模板「${data.template.name}」（识别 ${data.template.headerFields.length} 项表头 · ${data.template.sections.length} 个栏目），以后可直接按此格式导出！`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传本校模板失败');
    } finally {
      setUploading(false);
    }
  };

  const handleClearTemplate = async () => {
    try {
      await fetch('/api/lesson-prep/parse-template', { method: 'DELETE' });
      onSchoolTemplateUpdated?.(null);
      toast.success('已清除本校自定义模板');
    } catch {
      toast.error('清除模板失败');
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleUploadTemplate(file);
        }}
      />
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-testid="qisi-export-docx-btn"
            disabled={exporting || uploading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#0e7490]/30 bg-[#0e7490]/[0.07] px-3 text-[12.5px] font-medium text-[#0e7490] transition-colors hover:bg-[#0e7490]/14 disabled:opacity-60 dark:text-cyan-300"
          >
            {exporting || uploading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <FileText className="size-3.5" />
            )}
            <span>导出 Word</span>
            <ChevronDown className="size-3 opacity-70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" sideOffset={6} className="w-[300px] p-1.5">
          <DropdownMenuLabel className="px-2 py-1 text-[11px] font-semibold text-muted-foreground">
            选择 Word 教案排版模板（含原生数学公式）
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {WORD_TEMPLATE_OPTIONS.map((opt) => (
            <DropdownMenuItem
              key={opt.id}
              data-testid={`qisi-export-tpl-${opt.id}`}
              onSelect={() => onExport(opt.id)}
              className="cursor-pointer flex-col items-start gap-0.5 rounded-md px-2.5 py-2"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-foreground">{opt.label}</span>
                <span className="rounded bg-[#0e7490]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#0e7490] dark:text-cyan-300">
                  {opt.badge}
                </span>
              </div>
              <span className="text-[11px] leading-snug text-muted-foreground">
                {opt.description}
              </span>
            </DropdownMenuItem>
          ))}

          <DropdownMenuSeparator />
          <DropdownMenuLabel className="px-2 py-1 text-[11px] font-semibold text-muted-foreground">
            本校专属教案格式
          </DropdownMenuLabel>

          {schoolTemplate ? (
            <div className="flex items-center gap-1 px-1">
              <DropdownMenuItem
                data-testid="qisi-export-tpl-custom"
                onSelect={() => onExport('custom_school')}
                className="flex-1 cursor-pointer flex-col items-start gap-0.5 rounded-md px-2 py-2"
              >
                <span className="text-[12.5px] font-medium text-emerald-700 dark:text-emerald-300">
                  🏫 按本校模板：{schoolTemplate.name}
                </span>
                <span className="line-clamp-1 text-[10.5px] text-muted-foreground">
                  {schoolTemplate.sections.slice(0, 4).join(' · ')}
                </span>
              </DropdownMenuItem>
              <button
                type="button"
                title="移除本校模板"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleClearTemplate();
                }}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ) : null}

          <DropdownMenuItem
            data-testid="qisi-upload-school-tpl-btn"
            onSelect={(e) => {
              e.preventDefault();
              fileInputRef.current?.click();
            }}
            className="cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[12.5px] font-medium text-[#0e7490] dark:text-cyan-300"
          >
            <Upload className="size-3.5 shrink-0" />
            <span>
              {schoolTemplate ? '重新上传本校 .docx 模板' : '上传本校 .docx 模板（自动克隆）'}
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

export type RewriteSectionKey =
  | 'learningObjectives'
  | 'subskills'
  | 'lessonStages'
  | 'differentiation'
  | 'socraticGuidelines';

const QUICK_REWRITE_PRESETS: Record<RewriteSectionKey, readonly string[]> = {
  learningObjectives: [
    '改写为新课标四维核心素养表述',
    '降低难度，更适合基础薄弱班',
    '精简提炼为 3 条可量化检测目标',
  ],
  subskills: [
    '补充更贴近学生真实考试的易错迷思',
    '把枢纽追问改得更口语化、有启发感',
    '提升思维深度，适配培优/奥赛班',
  ],
  lessonStages: [
    '把情景导入换成更贴近学生生活的案例',
    '压缩讲授时间，增加学生动手探究活动',
    '增加一道阶梯变式例题精讲环节',
  ],
  differentiation: [
    '让基础层脚手架更具体、可直接发给学生用',
    '把拓展层任务升级为竞赛/压轴思维迁移题',
    '精简描述，方便直接打印布置分层任务',
  ],
  socraticGuidelines: [
    '改写成老师课堂可直接照着问的追问话术',
    '增加针对卡壳学生的半步提示策略',
    '精炼为 3 条高可执行课堂守则',
  ],
};

/**
 * Compact per-section `✨ AI 局部改写` button with quick presets + custom input.
 * Calls `POST /api/lesson-prep/[id]/rewrite-block` and hands the non-destructive
 * preview back to the parent so the teacher can explicitly Accept or Discard.
 */
export function SectionAiRewriteTrigger({
  planId,
  section,
  disabled,
  onPreviewReady,
}: {
  planId: string;
  section: RewriteSectionKey;
  disabled?: boolean;
  onPreviewReady: (payload: { section: RewriteSectionKey; preview: unknown; summary: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [loading, setLoading] = useState(false);

  const runRewrite = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/lesson-prep/${encodeURIComponent(planId)}/rewrite-block`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section, instruction: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        section?: RewriteSectionKey;
        preview?: unknown;
        summary?: string;
        error?: string;
      };
      if (!res.ok || data.preview === undefined) {
        throw new Error(data.error || 'AI 局部改写失败');
      }
      onPreviewReady({
        section,
        preview: data.preview,
        summary: data.summary || '已生成改写预览，请确认是否采纳替换。',
      });
      setInstruction('');
      setOpen(false);
      toast.success('AI 局部改写已生成，请预览后点击「采纳替换」');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI 局部改写失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid={`qisi-rewrite-btn-${section}`}
          disabled={disabled || loading}
          className="inline-flex h-6 items-center gap-1 rounded-full border border-[#0e7490]/25 bg-[#0e7490]/[0.06] px-2.5 text-[11px] font-medium text-[#0e7490] transition-colors hover:bg-[#0e7490]/14 disabled:opacity-50 dark:text-cyan-300"
        >
          {loading ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Sparkles className="size-3" />
          )}
          <span>AI 局部改写</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6} className="w-[310px] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[12px] font-semibold text-foreground">
            ✨ 局部改写（先预览再采纳，不覆盖原稿）
          </span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
        <div className="space-y-1.5">
          {QUICK_REWRITE_PRESETS[section].map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={loading}
              onClick={() => void runRewrite(preset)}
              className="block w-full rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1.5 text-left text-[11.5px] text-foreground transition-colors hover:border-[#0e7490]/40 hover:bg-[#0e7490]/[0.06] disabled:opacity-50"
            >
              {preset}
            </button>
          ))}
        </div>
        <form
          className="mt-2.5 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void runRewrite(instruction);
          }}
        >
          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="或输入自定义要求，如：加入生活实验..."
            className="h-8 flex-1 rounded-lg border border-border bg-background px-2.5 text-[12px] outline-none focus:border-[#0e7490]"
          />
          <button
            type="submit"
            disabled={loading || !instruction.trim()}
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-[#0e7490] px-3 text-[12px] font-medium text-white hover:bg-[#0b5e75] disabled:opacity-50"
          >
            {loading ? <Loader2 className="size-3.5 animate-spin" /> : '改写'}
          </button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
