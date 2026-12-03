'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ClipboardList,
  Clock,
  Layers,
  Loader2,
  Play,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  WorkbenchShellExtensionsProvider,
  type WorkbenchShellExtensions,
} from '@/lib/workbench/shell-extensions';
import { createWorkbenchSession } from '@/lib/workbench/session-store';
import {
  buildClassroomPromptFromLesson,
  type LessonPlanRecord,
} from '@/lib/qisi/lesson-prep-types';
import { formatTextbookShortBadge } from '@/lib/qisi/textbook-catalog';
import { LessonPrepWorkspace } from './LessonPrepWorkspace';

function navigateWorkspace(href: string) {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === '/workspace') {
    window.history.pushState(null, '', href);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } else {
    window.location.assign(href);
  }
}

function QisiRecentStudioShelf() {
  const [plans, setPlans] = useState<LessonPlanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [launchingId, setLaunchingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/lesson-prep', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { plans: [] }))
      .then((data: { plans?: LessonPlanRecord[] }) => {
        if (active) setPlans((data.plans ?? []).slice(0, 4));
      })
      .catch(() => {
        if (active) setPlans([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDirectLaunch = async (plan: LessonPlanRecord) => {
    if (launchingId) return;
    setLaunchingId(plan.id);
    try {
      const prompt = buildClassroomPromptFromLesson(plan);
      const session = await createWorkbenchSession({ prompt });
      toast.success(`正在根据《${plan.title}》构建互动课堂`);
      window.location.assign(`/workspace?session=${encodeURIComponent(session.id)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '启动互动课堂失败');
      setLaunchingId(null);
    }
  };

  return (
    <div data-testid="qisi-home-quick-entry" className="w-full space-y-3.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ClipboardList className="size-4 text-[#0e7490] dark:text-cyan-400" aria-hidden="true" />
          <h2 className="text-[13.5px] font-semibold text-foreground">我的教案</h2>
          <span className="text-[12px] text-muted-foreground">
            对话生成自动沉淀 · 支持组件精修、Word 导出与一键转课件
          </span>
        </div>
        <button
          type="button"
          onClick={() => navigateWorkspace('/workspace?view=lesson-prep')}
          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#0e7490] transition-colors hover:underline dark:text-cyan-400"
        >
          进入我的教案
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-[132px] animate-pulse rounded-2xl border border-border/60 bg-card/70"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className="group flex flex-col justify-between gap-4 rounded-2xl border border-border/80 bg-card p-5 transition-all hover:border-[#0e7490]/40 hover:shadow-xs"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
                  <span className="rounded-md border border-[#0e7490]/25 bg-[#0e7490]/10 px-2 py-0.5 font-medium text-[#0e7490] dark:bg-cyan-500/15 dark:text-cyan-300">
                    {formatTextbookShortBadge(plan)}
                  </span>
                  <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground/80">
                    {plan.subject}
                  </span>
                  <span>{plan.gradeLevel}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3" />
                    {plan.durationMins} 分钟
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Layers className="size-3" />
                    {plan.subskills.length} 个子技能
                  </span>
                </div>
                <h3 className="line-clamp-1 text-[15px] font-semibold tracking-tight text-foreground">
                  {plan.title}
                </h3>
                <p className="line-clamp-2 text-[12.5px] leading-relaxed text-muted-foreground">
                  {plan.learningObjectives[0] ?? plan.sourceMaterial}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-border/60 pt-3">
                <button
                  type="button"
                  onClick={() =>
                    navigateWorkspace(
                      `/workspace?view=lesson-prep&plan=${encodeURIComponent(plan.id)}`,
                    )
                  }
                  className="text-[12.5px] font-medium text-foreground/80 transition-colors hover:text-[#0e7490] dark:hover:text-cyan-300"
                >
                  查看与编辑教案
                </button>
                <button
                  type="button"
                  disabled={launchingId !== null}
                  onClick={() => void handleDirectLaunch(plan)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#0e7490] px-3 text-[12px] font-medium text-white transition-colors hover:bg-[#0b5e75] disabled:opacity-60"
                >
                  {launchingId === plan.id ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <Play className="size-3 fill-current" />
                  )}
                  一键开课
                </button>
              </div>
            </article>
          ))}

          {/* Add new lesson plan card */}
          <button
            type="button"
            onClick={() => navigateWorkspace('/workspace?view=lesson-prep&new=1')}
            className="flex min-h-[132px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border/90 bg-card/40 p-5 text-center transition-all hover:border-[#0e7490]/50 hover:bg-card"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-[#0e7490]/10 text-[#0e7490] dark:bg-cyan-500/15 dark:text-cyan-300">
              <Plus className="size-4" />
            </span>
            <span className="text-[13.5px] font-semibold text-foreground">新建 AI 备课教案</span>
            <span className="text-[12px] text-muted-foreground">
              支持课题输入或上传 PDF / 讲义
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

export function QisiShellExtensionsProvider({ children }: { readonly children: ReactNode }) {
  const extensions = useMemo<WorkbenchShellExtensions>(
    () => ({
      guideCourse: false,
      navItems: [
        {
          id: 'lesson-prep',
          label: '我的教案',
          icon: ClipboardList,
          render: () => <LessonPrepWorkspace />,
        },
      ],
      homeSection: <QisiRecentStudioShelf />,
    }),
    [],
  );

  return (
    <WorkbenchShellExtensionsProvider value={extensions}>
      {children}
    </WorkbenchShellExtensionsProvider>
  );
}
