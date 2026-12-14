'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '@/lib/hooks/use-i18n';
import { useWorkbenchShellExtensions } from '@/lib/workbench/shell-extensions';
import { useBrand } from '@/lib/brand/brand-context';
import { ProLaunchPanel, type PromptSeed } from '@/components/workbench/ProLaunchPanel';
import type { CourseMentionSource } from '@/lib/workbench/course-mention';
import type { MaterialSeed } from '@/components/workbench/compose-extras';
import type { LessonPlanRecord } from '@/lib/qisi/lesson-prep-types';
import { cn } from '@/lib/utils/cn';
import { BookMarked } from 'lucide-react';
import { TeacherProfileDialog, useTeacherProfile } from '@/components/qisi/TeacherProfileDialog';
import { AccountSyncButton } from '@/components/qisi/AccountAuthDialog';
import { TextbookInlinePicker, type TextbookValue } from '@/components/qisi/TextbookSelector';

const CLASSROOM_PRESETS = [
  {
    tag: '生成教案',
    label: '初二物理 · 压强教案',
    prompt:
      '帮我生成一节初二物理《压强》的 45 分钟结构化教案，重点突破“压力与重力混淆”迷思，并附带一份板书设计和一道随堂例题。',
  },
  {
    tag: '初中数学',
    label: '初二勾股定理课件',
    prompt:
      '请为初二学生设计一节《勾股定理的发现与验证》纯教师备课课件与逐字授课稿（45分钟），从校园斜坡真实情境切入，先引导学生观察面积关系再抽象出 $a^2+b^2=c^2$，不要直接灌输结论。',
  },
  {
    tag: '高中语文',
    label: '议论文“让步反驳”思辨',
    prompt:
      '请设计一节高二语文《议论文让步反驳逻辑链》备课课件与逐字稿，以“AI 时代是否还需要深度背诵”为议题，带领学生辨析稻草人谬误并现场升格病文。',
  },
  {
    tag: '初中英语',
    label: '宾语从句真实语境表达',
    prompt:
      '请设计一节初二英语《宾语从句语序与时态呼应》备课课件与逐字稿，通过真实校园采访情境让学生自主发现陈述语序规律，穿插即时诊断问答。',
  },
] as const;

type HomeStudioMode = 'classroom' | 'lesson-prep';

function navigateToWorkspaceView(href: string) {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === '/workspace') {
    window.history.pushState(null, '', href);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } else {
    window.location.assign(href);
  }
}

export function WorkspaceHome({
  composerReset,
  courseOptions,
  onOpenSession,
  onOpenSessionAfterLeaving,
  materialSeed,
  onMaterialSeedConsumed,
  promptSeed,
  onPromptSeedConsumed,
}: {
  readonly composerReset: number;
  readonly courseOptions: readonly CourseMentionSource[];
  readonly onOpenSession: (sessionId: string) => void;
  readonly onOpenSessionAfterLeaving: (sessionId: string) => void;
  readonly materialSeed?: MaterialSeed | null;
  readonly onMaterialSeedConsumed?: (key: number) => void;
  readonly promptSeed?: PromptSeed | null;
  readonly onPromptSeedConsumed?: (key: number) => void;
}) {
  const { t } = useI18n();
  const brand = useBrand();
  const { homeSection } = useWorkbenchShellExtensions();

  const [mode, setMode] = useState<HomeStudioMode>('classroom');
  const [profileOpen, setProfileOpen] = useState(false);
  const {
    profile: teacherProfile,
    setProfile: setTeacherProfile,
    summary: profileSummary,
    switchPreset,
  } = useTeacherProfile();
  const [localPromptSeed, setLocalPromptSeed] = useState<PromptSeed | null>(null);
  const seedKeyRef = useRef(1);

  // Inline Lesson Prep Studio form state
  const [topic, setTopic] = useState('');
  const [subject, setSubject] = useState('高中物理');
  const [gradeLevel, setGradeLevel] = useState('高一');
  const [durationMins, setDurationMins] = useState(45);
  const [textbook, setTextbook] = useState<TextbookValue>({
    textbookVersion: '',
    textbookVolume: '',
    textbookChapter: '',
  });
  const [notes, setNotes] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (teacherProfile.subject) setSubject(teacherProfile.subject);
    if (teacherProfile.gradeLevel) setGradeLevel(teacherProfile.gradeLevel);
    if (teacherProfile.textbookVersion || teacherProfile.textbookVolume) {
      setTextbook((prev) => ({
        ...prev,
        textbookVersion: teacherProfile.textbookVersion || prev.textbookVersion,
        textbookVolume: teacherProfile.textbookVolume || '',
      }));
    }
  }, [
    teacherProfile.activePresetId,
    teacherProfile.subject,
    teacherProfile.gradeLevel,
    teacherProfile.textbookVersion,
    teacherProfile.textbookVolume,
  ]);

  const effectivePromptSeed = promptSeed ?? localPromptSeed;

  const handleApplyPreset = (prompt: string) => {
    seedKeyRef.current += 1;
    setLocalPromptSeed({ key: seedKeyRef.current, text: prompt, send: false });
  };

  const handleGenerateLessonPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || generatingPlan) return;
    setGeneratingPlan(true);
    try {
      let res: Response;
      if (uploadFile) {
        const form = new FormData();
        form.append('topic', topic.trim());
        form.append('subject', subject.trim() || '综合学科');
        form.append('gradeLevel', gradeLevel.trim() || '通用学段');
        form.append('durationMins', String(durationMins));
        form.append('textbookVersion', textbook.textbookVersion.trim());
        form.append('textbookVolume', textbook.textbookVolume.trim());
        form.append('textbookChapter', textbook.textbookChapter.trim());
        form.append('notes', notes.trim());
        form.append('file', uploadFile);
        res = await fetch('/api/lesson-prep', { method: 'POST', body: form });
      } else {
        res = await fetch('/api/lesson-prep', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: topic.trim(),
            subject: subject.trim() || '综合学科',
            gradeLevel: gradeLevel.trim() || '通用学段',
            durationMins,
            textbookVersion: textbook.textbookVersion.trim(),
            textbookVolume: textbook.textbookVolume.trim(),
            textbookChapter: textbook.textbookChapter.trim(),
            notes: notes.trim(),
          }),
        });
      }
      const data = (await res.json()) as { plan?: LessonPlanRecord; error?: string };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || '生成结构化教案失败');
      }
      toast.success(`教案《${data.plan.title}》已生成并存入教研库`);
      setTopic('');
      setNotes('');
      setUploadFile(null);
      navigateToWorkspaceView(`/workspace?view=lesson-prep&plan=${encodeURIComponent(data.plan.id)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '生成教案失败，请稍后重试');
    } finally {
      setGeneratingPlan(false);
    }
  };

  return (
    <main
      data-testid="pro-workspace-home"
      aria-label={t('workspace.homeAria')}
      className="ws-canvas relative flex min-w-0 flex-1 flex-col overflow-y-auto"
    >
      <div className="mx-auto w-full max-w-[920px] px-6 pb-20 pt-10 sm:px-8 lg:px-10">
        {/* Qisi AI Editorial Studio Header — completely distinct from centered chat-bot heroes */}
        <header
          className="ws-enter ws-d1 flex flex-col gap-5 border-b border-border/70 pb-7 sm:flex-row sm:items-end sm:justify-between"
          data-testid="pro-workspace-first-screen"
        >
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5" data-testid="pro-workspace-hero-lockup">
              <img
                src={brand.markSrc}
                alt={brand.productName}
                data-testid="pro-workspace-hero-logo"
                className="size-8 rounded-lg shadow-xs"
              />
              <span className="text-[13px] font-semibold tracking-wide text-[#0e7490] dark:text-cyan-400">
                {brand.productName} · 教学创作台
              </span>
              <button
                type="button"
                data-testid="qisi-teacher-profile-btn"
                onClick={() => setProfileOpen(true)}
                className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-[#0e7490]/25 bg-[#0e7490]/[0.06] px-2.5 py-0.5 text-[11.5px] font-medium text-[#0e7490] transition-colors hover:bg-[#0e7490]/12 dark:text-cyan-300"
                title="设置与切换多套常任学科、教材版本与班情，全站自动带入"
              >
                <BookMarked className="size-3" />
                <span>{profileSummary ? `备课档案：${profileSummary}` : '设置备课档案'}</span>
              </button>
              <AccountSyncButton />
              {teacherProfile.presets && teacherProfile.presets.length > 1 ? (
                <div className="flex flex-wrap items-center gap-1">
                  {teacherProfile.presets.map((preset) => {
                    const active = preset.id === teacherProfile.activePresetId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          if (!active) void switchPreset(preset.id);
                        }}
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[11px] transition-colors',
                          active
                            ? 'border-[#0e7490] bg-[#0e7490] font-medium text-white'
                            : 'border-border/70 bg-background text-muted-foreground hover:border-[#0e7490]/45 hover:text-foreground',
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
            <TeacherProfileDialog
              open={profileOpen}
              onOpenChange={setProfileOpen}
              profile={teacherProfile}
              onSaved={setTeacherProfile}
            />
            <h1 className="text-[26px] font-semibold tracking-tight text-foreground sm:text-[29px]">
              今天准备打磨哪一节精品好课？
            </h1>
            <p
              className="text-[13.5px] leading-relaxed text-muted-foreground"
              data-testid="pro-workspace-hero-tagline"
            >
              {t('home.slogan')} — 从教研备课、迷思诊断到逐字授课稿与精品课件制作，一站式连贯完成。
            </p>
          </div>

          {/* Studio Mode Switcher */}
          <div
            role="tablist"
            aria-label="创作模式切换"
            className="inline-flex shrink-0 items-center rounded-xl border border-border/80 bg-[#f0ede5] p-1 dark:bg-white/[0.06]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'classroom'}
              onClick={() => setMode('classroom')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-medium transition-all',
                mode === 'classroom'
                  ? 'bg-[#0e7490] text-white shadow-xs dark:bg-cyan-500 dark:text-slate-950'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <BookOpen className="size-3.5" aria-hidden="true" />
              AI 对话备课
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'lesson-prep'}
              onClick={() => setMode('lesson-prep')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-medium transition-all',
                mode === 'lesson-prep'
                  ? 'bg-[#0e7490] text-white shadow-xs dark:bg-cyan-500 dark:text-slate-950'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <ClipboardList className="size-3.5" aria-hidden="true" />
              表单速建教案
            </button>
          </div>
        </header>

        {/* Main Studio Creation Surface */}
        <section className="ws-enter ws-d2 mt-7">
          {mode === 'classroom' ? (
            <div className="space-y-4">
              <div className="ws-home-composer">
                <ProLaunchPanel
                  autoFocus
                  focusSignal={composerReset}
                  variant="workspace"
                  courseOptions={courseOptions}
                  onSessionCreated={onOpenSession}
                  onSessionCreatedAfterLeaving={onOpenSessionAfterLeaving}
                  materialSeed={materialSeed}
                  onMaterialSeedConsumed={onMaterialSeedConsumed}
                  promptSeed={effectivePromptSeed}
                  onPromptSeedConsumed={(key) => {
                    onPromptSeedConsumed?.(key);
                    setLocalPromptSeed((curr) => (curr?.key === key ? null : curr));
                  }}
                />
              </div>

              {/* Discipline Scenario Starters */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[12px] font-medium text-muted-foreground">快捷场景：</span>
                {CLASSROOM_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleApplyPreset(preset.prompt)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1 text-[12px] text-foreground/85 transition-all hover:border-[#0e7490]/45 hover:bg-[#0e7490]/[0.05] hover:text-[#0e7490] dark:hover:text-cyan-300"
                  >
                    <span className="text-[10.5px] font-medium text-muted-foreground">
                      {preset.tag}
                    </span>
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleGenerateLessonPlan(e)}
              className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs"
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-foreground">
                    快速生成结构化教研教案
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    自动产出学习目标、4 阶段课堂节拍、子技能与迷思诊断、Tomlinson 三层分层脚手架及苏格拉底守则。
                  </p>
                </div>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-foreground">
                    本节课核心课题 / 知识点 <span className="text-destructive">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    disabled={generatingPlan}
                    placeholder="例如：初二数学 勾股定理的发现与验证 / 高中生物 光合作用光反应与暗反应"
                    className="h-10 w-full rounded-xl border border-border bg-background px-3.5 text-[13.5px] outline-none transition-colors focus:border-[#0e7490]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-foreground">
                      学科
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      disabled={generatingPlan}
                      className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[13px] outline-none focus:border-[#0e7490]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-foreground">
                      授课学段 / 年级
                    </label>
                    <input
                      type="text"
                      value={gradeLevel}
                      onChange={(e) => setGradeLevel(e.target.value)}
                      disabled={generatingPlan}
                      className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[13px] outline-none focus:border-[#0e7490]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-foreground">
                      计划课时（分钟）
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={180}
                      value={durationMins}
                      onChange={(e) => setDurationMins(Number(e.target.value) || 45)}
                      disabled={generatingPlan}
                      className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[13px] outline-none focus:border-[#0e7490]"
                    />
                  </div>
                </div>

                <TextbookInlinePicker
                  subject={subject}
                  gradeLevel={gradeLevel}
                  value={textbook}
                  onChange={setTextbook}
                  onPickChapter={(ch, gradeHint) => {
                    if (!topic.trim()) setTopic(ch);
                    if (gradeHint) setGradeLevel(gradeHint);
                  }}
                  compact
                  testIdPrefix="qisi-home-textbook"
                />

                <div>
                  <label className="mb-1 block text-[12px] font-medium text-foreground">
                    学情痛点与教学侧重（选填）
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={generatingPlan}
                    placeholder="例如：班里基础层容易把直角边与斜边搞混，希望用网格面积法引入再推公式"
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] outline-none focus:border-[#0e7490]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div>
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".pdf,.md,.txt,application/pdf,text/plain,text/markdown"
                      className="hidden"
                      onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                    />
                    {uploadFile ? (
                      <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/60 px-3 py-1.5 text-[12px]">
                        <FileText className="size-3.5 text-[#0e7490]" />
                        <span className="max-w-[220px] truncate">{uploadFile.name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setUploadFile(null);
                            if (fileRef.current) fileRef.current.value = '';
                          }}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={generatingPlan}
                        onClick={() => fileRef.current?.click()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-border px-3 text-[12.5px] text-muted-foreground transition-colors hover:border-[#0e7490]/50 hover:text-foreground"
                      >
                        <Upload className="size-3.5" />
                        附加教材 PDF / 讲义（选填）
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={generatingPlan || !topic.trim()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0e7490] px-4 text-[13px] font-medium text-white shadow-xs transition-colors hover:bg-[#0b5e75] disabled:opacity-60"
                  >
                    {generatingPlan ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        正在生成教案（约 30～50 秒）…
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-3.5" />
                        AI 生成结构化教案
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </section>

        {/* Live Teaching Assets Shelf (Recent Lesson Plans & Quick Launch) */}
        <section data-testid="pro-workspace-featured" className="mt-10 w-full">
          {homeSection ? (
            <div className="w-full" data-testid="pro-workspace-host-section">
              {homeSection}
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
