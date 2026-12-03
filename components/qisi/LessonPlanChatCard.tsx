'use client';

import { useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  ClipboardList,
  Clock,
  FileText,
  Layers,
  Loader2,
  Play,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import type { LessonPlanRecord } from '@/lib/qisi/lesson-prep-types';
import { exportLessonPlanDocx } from '@/lib/qisi/export-lesson-docx';

export interface LessonPlanCardData {
  readonly id: string;
  readonly title: string;
  readonly subject: string;
  readonly gradeLevel: string;
  readonly durationMins: number;
  readonly textbookVersion?: string;
  readonly textbookVolume?: string;
  readonly textbookChapter?: string;
  readonly objectivesCount: number;
  readonly subskillsCount: number;
  readonly stagesCount: number;
  readonly customBlocksCount: number;
  readonly objectivesPreview: readonly string[];
  readonly stageNames: readonly string[];
  readonly customBlockTitles: readonly string[];
  readonly isTemplate?: boolean;
  readonly forked?: boolean;
  readonly adaptedFromTitle?: string;
  readonly rememberedToProfile?: boolean;
  readonly linkedStageId?: string;
}

function navigateToMyLessonPlan(planId: string) {
  if (typeof window === 'undefined') return;
  const href = `/workspace?view=lesson-prep&plan=${encodeURIComponent(planId)}`;
  if (window.location.pathname === '/workspace') {
    window.history.pushState(null, '', href);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } else {
    window.location.assign(href);
  }
}

export function extractLessonPlanCard(
  toolName: string | undefined,
  toolDetails: unknown,
): { action: 'created' | 'updated'; plan: LessonPlanCardData } | null {
  if (
    toolName !== 'create_lesson_plan' &&
    toolName !== 'update_lesson_plan' &&
    toolName !== 'adapt_lesson_plan_textbook'
  ) {
    return null;
  }
  if (!toolDetails || typeof toolDetails !== 'object' || Array.isArray(toolDetails)) return null;
  const details = toolDetails as Record<string, unknown>;
  const raw = details.lessonPlan;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id || typeof obj.title !== 'string') return null;

  return {
    action: details.action === 'updated' || toolName === 'update_lesson_plan' ? 'updated' : 'created',
    plan: {
      id: obj.id,
      title: obj.title,
      subject: typeof obj.subject === 'string' ? obj.subject : '通用学科',
      gradeLevel: typeof obj.gradeLevel === 'string' ? obj.gradeLevel : '',
      durationMins: typeof obj.durationMins === 'number' ? obj.durationMins : 45,
      textbookVersion: typeof obj.textbookVersion === 'string' ? obj.textbookVersion : undefined,
      textbookVolume: typeof obj.textbookVolume === 'string' ? obj.textbookVolume : undefined,
      textbookChapter: typeof obj.textbookChapter === 'string' ? obj.textbookChapter : undefined,
      objectivesCount: typeof obj.objectivesCount === 'number' ? obj.objectivesCount : 0,
      subskillsCount: typeof obj.subskillsCount === 'number' ? obj.subskillsCount : 0,
      stagesCount: typeof obj.stagesCount === 'number' ? obj.stagesCount : 0,
      customBlocksCount: typeof obj.customBlocksCount === 'number' ? obj.customBlocksCount : 0,
      objectivesPreview: Array.isArray(obj.objectivesPreview)
        ? obj.objectivesPreview.filter((x): x is string => typeof x === 'string')
        : [],
      stageNames: Array.isArray(obj.stageNames)
        ? obj.stageNames.filter((x): x is string => typeof x === 'string')
        : [],
      customBlockTitles: Array.isArray(obj.customBlockTitles)
        ? obj.customBlockTitles.filter((x): x is string => typeof x === 'string')
        : [],
      isTemplate: Boolean(obj.isTemplate),
      forked: Boolean(obj.forked || details.forked),
      adaptedFromTitle: typeof obj.adaptedFromTitle === 'string' ? obj.adaptedFromTitle : undefined,
      rememberedToProfile: Boolean(obj.rememberedToProfile),
      linkedStageId: typeof obj.linkedStageId === 'string' ? obj.linkedStageId : undefined,
    },
  };
}

export function LessonPlanChatCard({
  action,
  plan,
  onGenerateCourseware,
}: {
  readonly action: 'created' | 'updated';
  readonly plan: LessonPlanCardData;
  readonly onGenerateCourseware?: (prompt: string) => Promise<boolean>;
}) {
  const [exporting, setExporting] = useState(false);
  const [sending, setSending] = useState(false);

  const handleExportWord = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await fetch(`/api/lesson-prep/${encodeURIComponent(plan.id)}`, {
        cache: 'no-store',
      });
      const data = (await res.json()) as { plan?: LessonPlanRecord; error?: string };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || '加载完整教案失败');
      }
      await exportLessonPlanDocx(data.plan);
      toast.success('已导出标准 Word (.docx) 教案');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出 Word 教案失败');
    } finally {
      setExporting(false);
    }
  };

  const handleGenerateCourseware = async () => {
    if (!onGenerateCourseware || sending) return;
    setSending(true);
    try {
      const prompt = `请严格读取我刚保存的教案《${plan.title}》（planId: ${plan.id}），按照教案中的学习目标、子技能迷思诊断、教学环节、分层脚手架和扩展教学组件，为我制作一套配套的课堂演示课件与逐字授课稿，并在课件创建完成后关联回这份教案。`;
      await onGenerateCourseware(prompt);
    } finally {
      setSending(false);
    }
  };

  const statusLabel = plan.adaptedFromTitle
    ? '已完成同课异构重构并存入「我的教案」'
    : plan.forked
      ? '已派生个人副本并存入「我的教案」'
      : action === 'updated'
        ? '已同步更新至「我的教案」'
        : '已自动存入「我的教案」';

  const textbookBadge = [plan.textbookVersion, plan.textbookVolume, plan.textbookChapter]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      data-testid="qisi-chat-lesson-card"
      data-plan-id={plan.id}
      className="my-2.5 overflow-hidden rounded-2xl border border-[#0e7490]/25 bg-card shadow-xs"
    >
      {/* Top accent bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-[#0e7490]/[0.05] px-4 py-2.5 dark:bg-cyan-500/10">
        <div className="flex items-center gap-2 text-[12px] font-medium text-[#0e7490] dark:text-cyan-300">
          <ClipboardList className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{statusLabel}</span>
          {plan.rememberedToProfile ? (
            <span className="rounded-full bg-[#0e7490]/15 px-2 py-0.5 text-[10.5px]">
              已记入备课档案
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          {textbookBadge ? (
            <span
              data-testid="qisi-chat-lesson-textbook-badge"
              className="rounded-md border border-[#0e7490]/30 bg-[#0e7490]/10 px-2 py-0.5 font-medium text-[#0e7490] dark:text-cyan-300"
            >
              {textbookBadge}
            </span>
          ) : null}
          <span className="rounded-md bg-background/90 px-2 py-0.5 font-medium text-foreground/85 ring-1 ring-border/70">
            {plan.subject}
          </span>
          {plan.gradeLevel ? <span>{plan.gradeLevel}</span> : null}
          <span>·</span>
          <span className="inline-flex items-center gap-0.5">
            <Clock className="size-3" aria-hidden="true" />
            {plan.durationMins} 分钟
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="space-y-3 px-4 py-3.5">
        <div>
          <h4 className="text-[15px] font-semibold tracking-tight text-foreground">
            {plan.title}
          </h4>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <BookOpen className="size-3 text-[#0e7490]" aria-hidden="true" />
              {plan.objectivesCount} 条目标
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Layers className="size-3 text-[#0e7490]" aria-hidden="true" />
              {plan.subskillsCount} 个子技能
            </span>
            <span>·</span>
            <span>{plan.stagesCount} 个教学环节</span>
            {plan.customBlocksCount > 0 ? (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-medium text-[#0e7490] dark:text-cyan-300">
                  <Sparkles className="size-3" aria-hidden="true" />
                  {plan.customBlocksCount} 个扩展组件
                </span>
              </>
            ) : null}
          </div>
        </div>

        {plan.objectivesPreview.length > 0 ? (
          <ul className="space-y-1 rounded-xl bg-muted/40 px-3 py-2 text-[12px] leading-relaxed text-foreground/85">
            {plan.objectivesPreview.map((obj, idx) => (
              <li key={idx} className="line-clamp-2 flex items-start gap-1.5">
                <span className="mt-0.5 font-semibold text-[#0e7490]">{idx + 1}.</span>
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {plan.stageNames.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {plan.stageNames.slice(0, 5).map((name, idx) => (
              <span
                key={idx}
                className="rounded-md border border-border/70 bg-background px-2 py-0.5 text-[11px] text-muted-foreground"
              >
                {idx + 1}. {name}
              </span>
            ))}
          </div>
        ) : null}

        {plan.customBlockTitles.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-muted-foreground">包含组件：</span>
            {plan.customBlockTitles.slice(0, 5).map((title, idx) => (
              <span
                key={idx}
                className="rounded-md bg-[#0e7490]/10 px-2 py-0.5 font-medium text-[#0e7490] dark:bg-cyan-500/15 dark:text-cyan-300"
              >
                {title}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 bg-muted/20 px-4 py-2.5">
        <button
          type="button"
          data-testid="qisi-chat-lesson-open-btn"
          onClick={() => navigateToMyLessonPlan(plan.id)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-[12px] font-medium text-foreground transition-colors hover:border-[#0e7490]/50 hover:text-[#0e7490]"
        >
          在「我的教案」精修
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="qisi-chat-lesson-docx-btn"
          onClick={() => void handleExportWord()}
          disabled={exporting}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#0e7490]/35 bg-[#0e7490]/5 px-3 text-[12px] font-medium text-[#0e7490] transition-colors hover:bg-[#0e7490]/10 disabled:opacity-60 dark:text-cyan-300"
        >
          {exporting ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <FileText className="size-3.5" aria-hidden="true" />
          )}
          导出 Word
        </button>

        {onGenerateCourseware ? (
          <button
            type="button"
            data-testid="qisi-chat-lesson-courseware-btn"
            onClick={() => void handleGenerateCourseware()}
            disabled={sending}
            className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0e7490] px-3 text-[12px] font-medium text-white shadow-xs transition-colors hover:bg-[#0b5e75] disabled:opacity-60"
          >
            {sending ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="size-3 fill-current" aria-hidden="true" />
            )}
            以此教案生成课件
          </button>
        ) : null}
      </div>
    </div>
  );
}
