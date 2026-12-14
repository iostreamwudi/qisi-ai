'use client';

import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, ChevronDown, FolderTree, Sparkles, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  formatTextbookShortBadge,
  getEditionsForSubject,
  getVolumeNodesForTextbook,
  inferStageAndSubjectFromPrompt,
  inferStageFromSubjectOrGrade,
  K12_STAGES,
  SUBJECTS_BY_STAGE,
  UNIVERSAL_TEXTBOOK,
  type K12Stage,
} from '@/lib/qisi/textbook-catalog';
import { cn } from '@/lib/utils';

export interface TextbookValue {
  readonly textbookVersion: string;
  readonly textbookVolume: string;
  readonly textbookChapter: string;
}

export function TextbookInlinePicker({
  subject = '',
  gradeLevel = '',
  value,
  onChange,
  onPickChapter,
  compact = false,
  testIdPrefix = 'qisi-textbook',
}: {
  readonly subject?: string;
  readonly gradeLevel?: string;
  readonly value: TextbookValue;
  readonly onChange: (next: TextbookValue) => void;
  readonly onPickChapter?: (chapter: string, gradeHint?: string) => void;
  readonly compact?: boolean;
  readonly testIdPrefix?: string;
}) {
  const stage = (inferStageFromSubjectOrGrade(subject, gradeLevel) || '初中') as K12Stage;
  const editions = useMemo(
    () => [...getEditionsForSubject(subject, stage), UNIVERSAL_TEXTBOOK],
    [subject, stage],
  );
  const volumeNodes = useMemo(
    () => getVolumeNodesForTextbook(subject, value.textbookVersion, stage),
    [subject, value.textbookVersion, stage],
  );

  const activeVolumeNode = useMemo(
    () => volumeNodes.find((v) => v.volume === value.textbookVolume) ?? null,
    [volumeNodes, value.textbookVolume],
  );
  const [chapterBrowserOpen, setChapterBrowserOpen] = useState(false);

  return (
    <div
      data-testid={`${testIdPrefix}-picker`}
      className={cn(
        'space-y-2.5 rounded-xl border border-[#0e7490]/20 bg-[#0e7490]/[0.025]',
        compact ? 'p-2.5' : 'p-3.5',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#0e7490] dark:text-cyan-300">
          <BookOpen className="size-3.5" aria-hidden="true" />
          教材版本与册次章节（2024新版 / 支持自定义）
        </span>
        {activeVolumeNode && activeVolumeNode.units.length > 0 ? (
          <button
            type="button"
            data-testid={`${testIdPrefix}-chapter-toggle`}
            onClick={() => setChapterBrowserOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-[#0e7490]/30 bg-background px-2 py-0.5 text-[11px] font-medium text-[#0e7490] transition-colors hover:bg-[#0e7490]/5"
          >
            <FolderTree className="size-3" />
            {chapterBrowserOpen ? '收起章节目录' : '按章节目录点选'}
          </button>
        ) : null}
      </div>

      {/* Inputs row */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] text-muted-foreground">教材版本</label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-version-input`}
            value={value.textbookVersion}
            onChange={(e) => onChange({ ...value, textbookVersion: e.target.value })}
            placeholder="如：人教版（2024新版）"
            className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-[12.5px] outline-none focus:border-[#0e7490]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted-foreground">册次（可选）</label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-volume-input`}
            value={value.textbookVolume}
            onChange={(e) => onChange({ ...value, textbookVolume: e.target.value })}
            placeholder="如：八年级下册 / 必修一"
            className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-[12.5px] outline-none focus:border-[#0e7490]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-muted-foreground">单元 / 课题章节</label>
          <input
            type="text"
            data-testid={`${testIdPrefix}-chapter-input`}
            value={value.textbookChapter}
            onChange={(e) => onChange({ ...value, textbookChapter: e.target.value })}
            placeholder="如：第九章 第1节 压强"
            className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-[12.5px] outline-none focus:border-[#0e7490]"
          />
        </div>
      </div>

      {/* Edition Quick Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-muted-foreground">常用版本：</span>
        {editions.map((ed) => {
          const selected = value.textbookVersion === ed;
          return (
            <button
              key={ed}
              type="button"
              onClick={() => onChange({ ...value, textbookVersion: ed })}
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[11px] transition-colors',
                selected
                  ? 'border-[#0e7490] bg-[#0e7490] font-medium text-white'
                  : 'border-border/70 bg-background text-muted-foreground hover:border-[#0e7490]/45 hover:text-foreground',
              )}
            >
              {ed}
            </button>
          );
        })}
      </div>

      {/* Volume Quick Chips */}
      {volumeNodes.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground">册次：</span>
          {volumeNodes.slice(0, 8).map((v) => {
            const selected = value.textbookVolume === v.volume;
            return (
              <button
                key={v.volume}
                type="button"
                onClick={() => {
                  onChange({ ...value, textbookVolume: v.volume, textbookChapter: '' });
                  if (v.units.length > 0) setChapterBrowserOpen(true);
                }}
                className={cn(
                  'rounded-md border px-2 py-0.5 text-[11px] transition-colors',
                  selected
                    ? 'border-[#0e7490] bg-[#0e7490]/10 font-medium text-[#0e7490]'
                    : 'border-border/60 bg-background text-muted-foreground hover:border-[#0e7490]/40',
                )}
              >
                {v.volume}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Structured Chapter Tree */}
      {chapterBrowserOpen && activeVolumeNode && activeVolumeNode.units.length > 0 ? (
        <div
          data-testid={`${testIdPrefix}-chapter-tree`}
          className="max-h-[210px] space-y-2 overflow-y-auto rounded-lg border border-border/70 bg-background p-2.5"
        >
          {activeVolumeNode.units.map((u) => (
            <div key={u.unit} className="space-y-1">
              <div className="text-[11px] font-semibold text-muted-foreground">{u.unit}</div>
              <div className="flex flex-wrap gap-1.5">
                {u.chapters.map((ch) => {
                  const full = `${u.unit} ${ch}`;
                  const active = value.textbookChapter === full || value.textbookChapter === ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => {
                        onChange({ ...value, textbookChapter: full });
                        onPickChapter?.(ch, activeVolumeNode.gradeHint);
                        setChapterBrowserOpen(false);
                      }}
                      className={cn(
                        'rounded-md border px-2 py-0.5 text-left text-[11.5px] transition-colors',
                        active
                          ? 'border-[#0e7490] bg-[#0e7490]/10 font-medium text-[#0e7490]'
                          : 'border-border/60 bg-muted/20 text-foreground/85 hover:border-[#0e7490]/50 hover:bg-[#0e7490]/5',
                      )}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export interface ComposerTextbookChoice {
  readonly stage: K12Stage;
  readonly subject: string;
  readonly textbookVersion: string;
  readonly textbookVolume: string;
  readonly textbookChapter: string;
}

/**
 * Compact textbook selector capsule embedded directly inside the homepage chat
 * composer toolbar (right next to the Skill picker).
 */
export function TextbookComposerChip({
  value,
  onChange,
  disabled = false,
  promptText,
  defaultStage,
  defaultSubject,
  defaultVersion,
  defaultVolume,
  onPickChapterFillPrompt,
}: {
  readonly value: ComposerTextbookChoice | null;
  readonly onChange: (next: ComposerTextbookChoice | null) => void;
  readonly disabled?: boolean;
  readonly promptText?: string;
  readonly defaultStage?: K12Stage;
  readonly defaultSubject?: string;
  readonly defaultVersion?: string;
  readonly defaultVolume?: string;
  readonly onPickChapterFillPrompt?: (choice: ComposerTextbookChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<K12Stage>(defaultStage || '初中');
  const [subject, setSubject] = useState(defaultSubject || '初中物理');
  const [version, setVersion] = useState(defaultVersion || '');
  const [volume, setVolume] = useState(defaultVolume || '');
  const [chapter, setChapter] = useState('');

  const promptInferred = useMemo(() => inferStageAndSubjectFromPrompt(promptText), [promptText]);

  useEffect(() => {
    if (!open) return;
    if (value) {
      setStage(value.stage);
      setSubject(value.subject);
      setVersion(value.textbookVersion);
      setVolume(value.textbookVolume);
      setChapter(value.textbookChapter);
    } else if (promptInferred.stage || promptInferred.subject) {
      // Prompt takes priority over saved profile when teacher types another stage/subject (e.g. 高中数学)
      const nextStage = promptInferred.stage || defaultStage || '初中';
      const nextSub =
        promptInferred.subject ||
        (defaultStage === nextStage && defaultSubject ? defaultSubject : SUBJECTS_BY_STAGE[nextStage][0]);
      const matchesProfile =
        defaultStage === nextStage && (!defaultSubject || defaultSubject === nextSub);
      setStage(nextStage);
      setSubject(nextSub);
      setVersion(matchesProfile ? defaultVersion || '' : '');
      setVolume(matchesProfile ? defaultVolume || '' : '');
      setChapter('');
    } else {
      const inferred = defaultStage || inferStageFromSubjectOrGrade(defaultSubject, '') || '初中';
      setStage(inferred as K12Stage);
      setSubject(defaultSubject || SUBJECTS_BY_STAGE[inferred as K12Stage][0]);
      setVersion(defaultVersion || '');
      setVolume(defaultVolume || '');
      setChapter('');
    }
  }, [open, value, promptInferred, defaultStage, defaultSubject, defaultVersion, defaultVolume]);

  const editions = useMemo(() => [...getEditionsForSubject(subject, stage), UNIVERSAL_TEXTBOOK], [subject, stage]);
  const volumeNodes = useMemo(
    () => getVolumeNodesForTextbook(subject, version, stage),
    [subject, version, stage],
  );
  const activeVolumeNode = useMemo(
    () => volumeNodes.find((v) => v.volume === volume) ?? null,
    [volumeNodes, volume],
  );

  const chipLabel = value
    ? formatTextbookShortBadge({
        textbookVersion: value.textbookVersion,
        textbookVolume: value.textbookVolume,
      })
    : '教材·自动';

  const handleConfirm = () => {
    const cleanVer = version.trim() || UNIVERSAL_TEXTBOOK;
    const next: ComposerTextbookChoice = {
      stage,
      subject: subject.trim(),
      textbookVersion: cleanVer,
      textbookVolume: volume.trim(),
      textbookChapter: chapter.trim(),
    };
    onChange(next);
    setOpen(false);
  };

  return (
    <>
      <div className="inline-flex items-center">
        <button
          type="button"
          data-testid="pro-launch-textbook-btn"
          disabled={disabled}
          onClick={() => setOpen(true)}
          title={
            value
              ? `已锁定本次教材：${chipLabel}（点击更换或清除回自动识别）`
              : '教材·自动：AI 将根据您输入的年级、学科与课题自动判断或询问对应新版教材；点击可提前锁定指定版本与章节'
          }
          className={cn(
            'inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] font-medium transition-colors disabled:opacity-50',
            value
              ? 'border-[#0e7490]/40 bg-[#0e7490]/10 text-[#0e7490] hover:bg-[#0e7490]/15 dark:text-cyan-300'
              : 'border-border/75 bg-background/80 text-muted-foreground hover:border-[#0e7490]/40 hover:text-foreground',
          )}
        >
          <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="max-w-[165px] truncate">{chipLabel}</span>
          <ChevronDown className="size-3 shrink-0 opacity-70" aria-hidden="true" />
        </button>
        {value ? (
          <button
            type="button"
            aria-label="清除本次指定教材"
            onClick={() => onChange(null)}
            className="ml-0.5 inline-flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        ) : null}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-h-[88vh] overflow-y-auto sm:max-w-[600px]"
          data-testid="qisi-composer-textbook-dialog"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#0e7490]/10 text-[#0e7490]">
                <BookOpen className="size-4" />
              </span>
              <div>
                <DialogTitle className="text-[16px] font-semibold tracking-tight">
                  选择 K12 教材版本与章节目录
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-[12.5px] text-muted-foreground">
                  选定后，AI 将严格按该版教材的经典实验、前置知识边界、术语符号与栏目风格生成教案与课件。
                </DialogDescription>
              </div>
            </div>

            {/* Step 1: Stage & Subject */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-medium text-foreground/85">1. 学段与学科</span>
                <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
                  {K12_STAGES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setStage(st);
                        if (!SUBJECTS_BY_STAGE[st].includes(subject)) {
                          setSubject(SUBJECTS_BY_STAGE[st][0]);
                        }
                        setVolume('');
                        setChapter('');
                      }}
                      className={cn(
                        'rounded-md px-2.5 py-0.5 text-[12px] font-medium transition-colors',
                        stage === st
                          ? 'bg-[#0e7490] text-white'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SUBJECTS_BY_STAGE[stage].map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => {
                      setSubject(sub);
                      setVolume('');
                      setChapter('');
                    }}
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-[12px] transition-colors',
                      subject === sub
                        ? 'border-[#0e7490] bg-[#0e7490]/10 font-medium text-[#0e7490]'
                        : 'border-border/70 text-muted-foreground hover:border-[#0e7490]/40',
                    )}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2: Edition */}
            <div className="space-y-2">
              <label className="block text-[12px] font-medium text-foreground/85">
                2. 教材版本（支持点选新版或手动输入校本/地方版）
              </label>
              <div className="flex flex-wrap gap-1.5">
                {editions.map((ed) => (
                  <button
                    key={ed}
                    type="button"
                    onClick={() => {
                      setVersion(ed);
                      setChapter('');
                    }}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[12px] transition-colors',
                      version === ed
                        ? 'border-[#0e7490] bg-[#0e7490] font-medium text-white'
                        : 'border-border/75 bg-background text-foreground/80 hover:border-[#0e7490]/45',
                    )}
                  >
                    {ed}
                  </button>
                ))}
              </div>
              <input
                type="text"
                data-testid="qisi-composer-textbook-custom-input"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="或手动输入自定义教材，如：浙教版、沪教版五四制、校本讲义…"
                className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-[12.5px] outline-none focus:border-[#0e7490]"
              />
            </div>

            {/* Step 3: Volume & Chapter Tree */}
            <div className="space-y-2">
              <label className="block text-[12px] font-medium text-foreground/85">
                3. 册次与章节目录（可选，点选章节可精准对齐本课内容）
              </label>
              <div className="flex flex-wrap gap-1.5">
                {volumeNodes.map((v) => (
                  <button
                    key={v.volume}
                    type="button"
                    onClick={() => {
                      setVolume(v.volume);
                      setChapter('');
                    }}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-[11.5px] transition-colors',
                      volume === v.volume
                        ? 'border-[#0e7490] bg-[#0e7490]/10 font-medium text-[#0e7490]'
                        : 'border-border/70 bg-background text-muted-foreground hover:border-[#0e7490]/40',
                    )}
                  >
                    {v.volume}
                  </button>
                ))}
              </div>

              {activeVolumeNode && activeVolumeNode.units.length > 0 ? (
                <div className="max-h-[190px] space-y-2 overflow-y-auto rounded-xl border border-border/70 bg-muted/20 p-3">
                  {activeVolumeNode.units.map((u) => (
                    <div key={u.unit} className="space-y-1">
                      <div className="text-[11px] font-semibold text-muted-foreground">{u.unit}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {u.chapters.map((ch) => {
                          const full = `${u.unit} ${ch}`;
                          const active = chapter === full;
                          return (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => setChapter(full)}
                              className={cn(
                                'rounded-md border px-2 py-0.5 text-[11.5px] transition-colors',
                                active
                                  ? 'border-[#0e7490] bg-[#0e7490] font-medium text-white'
                                  : 'border-border/70 bg-background text-foreground/85 hover:border-[#0e7490]/45',
                              )}
                            >
                              {ch}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              <input
                type="text"
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                placeholder="手动补充单元/具体章节（可选），如：第九章 第1节 压强"
                className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-[12.5px] outline-none focus:border-[#0e7490]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
              <div className="flex items-center gap-2">
                {value ? (
                  <button
                    type="button"
                    onClick={() => {
                      onChange(null);
                      setOpen(false);
                    }}
                    className="h-8 rounded-lg border border-border px-2.5 text-[12px] text-muted-foreground hover:bg-muted"
                  >
                    恢复自动识别
                  </button>
                ) : null}
                {chapter && onPickChapterFillPrompt ? (
                  <button
                    type="button"
                    onClick={() => {
                      const choice: ComposerTextbookChoice = {
                        stage,
                        subject: subject.trim(),
                        textbookVersion: version.trim() || UNIVERSAL_TEXTBOOK,
                        textbookVolume: volume.trim(),
                        textbookChapter: chapter.trim(),
                      };
                      onChange(choice);
                      onPickChapterFillPrompt(choice);
                      setOpen(false);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#0e7490]/35 bg-[#0e7490]/5 px-2.5 text-[12px] font-medium text-[#0e7490] hover:bg-[#0e7490]/10"
                  >
                    <Sparkles className="size-3" />
                    选中并填入备课提示
                  </button>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="h-8 rounded-lg border border-border px-3 text-[12.5px] text-foreground/80 hover:bg-muted"
                >
                  取消
                </button>
                <button
                  type="button"
                  data-testid="qisi-composer-textbook-confirm-btn"
                  onClick={handleConfirm}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0e7490] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#0b5e75]"
                >
                  <Check className="size-3.5" />
                  确认教材
                </button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
