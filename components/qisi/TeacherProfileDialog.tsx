'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookMarked, Check, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  buildPresetLabel,
  EMPTY_TEACHER_PROFILE,
  hasTeacherProfileContent,
  type TeacherProfile,
  type TeachingPreset,
} from '@/lib/qisi/teacher-profile-types';
import {
  getEditionsForSubject,
  getVolumeNodesForTextbook,
  inferStageFromSubjectOrGrade,
  K12_STAGES,
  SUBJECTS_BY_STAGE,
  UNIVERSAL_TEXTBOOK,
  type K12Stage,
} from '@/lib/qisi/textbook-catalog';
import { cn } from '@/lib/utils';

const STYLE_PRESETS = [
  '启发追问型（多用生活类比与阶梯设问）',
  '夯实基础保姆型（放慢节奏，步骤拆细）',
  '严谨逻辑推导型（重概念辨析与规范表达）',
  '生动幽默情境型（故事化导入，活跃课堂）',
];

const PROFILE_SYNC_EVENT = 'qisi-teacher-profile-updated';

function broadcastProfileUpdate(profile: TeacherProfile) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<TeacherProfile>(PROFILE_SYNC_EVENT, { detail: profile }));
  }
}

function makeEmptyPreset(id: string): TeachingPreset {
  return {
    id,
    label: '新建授课配置',
    stage: '初中',
    subject: '',
    gradeLevel: '',
    textbookVersion: '',
    textbookVolume: '',
    classProfile: '',
    teachingStyle: '',
  };
}

export interface TeacherProfileDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly profile: TeacherProfile;
  readonly onSaved: (profile: TeacherProfile) => void;
}

export function TeacherProfileDialog({
  open,
  onOpenChange,
  profile,
  onSaved,
}: TeacherProfileDialogProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [presets, setPresets] = useState<TeachingPreset[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.displayName || '');
    const existing = profile.presets && profile.presets.length > 0 ? [...profile.presets] : [];
    if (existing.length === 0) {
      const initial: TeachingPreset = {
        id: 'tp_default',
        label: buildPresetLabel({
          subject: profile.subject,
          gradeLevel: profile.gradeLevel,
          textbookVersion: profile.textbookVersion,
        }),
        stage: inferStageFromSubjectOrGrade(profile.subject, profile.gradeLevel) || '初中',
        subject: profile.subject || '',
        gradeLevel: profile.gradeLevel || '',
        textbookVersion: profile.textbookVersion || '',
        textbookVolume: profile.textbookVolume || '',
        classProfile: profile.classProfile || '',
        teachingStyle: profile.teachingStyle || '',
      };
      setPresets([initial]);
      setActiveId(initial.id);
    } else {
      setPresets(existing);
      setActiveId(
        existing.some((p) => p.id === profile.activePresetId)
          ? (profile.activePresetId ?? existing[0].id)
          : existing[0].id,
      );
    }
  }, [open, profile]);

  const activePreset = useMemo(
    () => presets.find((p) => p.id === activeId) ?? presets[0] ?? makeEmptyPreset('tp_default'),
    [presets, activeId],
  );

  const updateActive = (patch: Partial<TeachingPreset>) => {
    setPresets((prev) =>
      prev.map((p) => {
        if (p.id !== activePreset.id) return p;
        const next = { ...p, ...patch };
        return {
          ...next,
          label: buildPresetLabel(next),
        };
      }),
    );
  };

  const handleAddPreset = () => {
    if (presets.length >= 8) {
      toast.error('最多支持保存 8 套常用授课配置');
      return;
    }
    const id = `tp_${Date.now().toString(36)}`;
    const next = makeEmptyPreset(id);
    setPresets((prev) => [...prev, next]);
    setActiveId(id);
  };

  const handleRemovePreset = (id: string) => {
    if (presets.length <= 1) return;
    const nextList = presets.filter((p) => p.id !== id);
    setPresets(nextList);
    if (activeId === id) {
      setActiveId(nextList[0]?.id ?? '');
    }
  };

  const stageKey = (K12_STAGES.includes(activePreset.stage as K12Stage)
    ? activePreset.stage
    : inferStageFromSubjectOrGrade(activePreset.subject, activePreset.gradeLevel) || '初中') as K12Stage;

  const editionSuggestions = useMemo(
    () => [...getEditionsForSubject(activePreset.subject, stageKey), UNIVERSAL_TEXTBOOK],
    [activePreset.subject, stageKey],
  );

  const volumeNodes = useMemo(
    () => getVolumeNodesForTextbook(activePreset.subject, activePreset.textbookVersion, stageKey),
    [activePreset.subject, activePreset.textbookVersion, stageKey],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Partial<TeacherProfile> = {
        displayName,
        activePresetId: activePreset.id,
        presets,
        subject: activePreset.subject,
        gradeLevel: activePreset.gradeLevel,
        textbookVersion: activePreset.textbookVersion,
        textbookVolume: activePreset.textbookVolume,
        classProfile: activePreset.classProfile,
        teachingStyle: activePreset.teachingStyle,
      };
      const res = await fetch('/api/teacher-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { profile?: TeacherProfile; error?: string };
      if (!res.ok || !data.profile) throw new Error(data.error || '保存失败');
      onSaved(data.profile);
      broadcastProfileUpdate(data.profile);
      onOpenChange(false);
      toast.success('教师备课档案已保存，当前授课配置将自动同步至全站');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存备课档案失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-[600px]"
        data-testid="qisi-teacher-profile-dialog"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#0e7490]/10 text-[#0e7490]">
              <BookMarked className="size-4" />
            </span>
            <div>
              <DialogTitle className="text-[16.5px] font-semibold tracking-tight">
                教师备课档案 · 多套授课配置
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[12.5px] text-muted-foreground">
                支持保存多套年级/学科/教材配置一键切换；提问未提教材时默认沿用当前激活配置，免打扰追问。
              </DialogDescription>
            </div>
          </div>

          {/* Preset Switcher Bar */}
          <div className="rounded-xl border border-border/70 bg-muted/25 p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11.5px] font-medium text-muted-foreground">
                常用授课配置（点击切换当前生效配置）
              </span>
              <button
                type="button"
                data-testid="qisi-add-profile-preset-btn"
                onClick={handleAddPreset}
                className="inline-flex items-center gap-1 rounded-md border border-[#0e7490]/30 bg-background px-2 py-0.5 text-[11.5px] font-medium text-[#0e7490] hover:bg-[#0e7490]/5"
              >
                <Plus className="size-3" />
                新增配置
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p, idx) => {
                const isActive = p.id === activePreset.id;
                return (
                  <div
                    key={p.id}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[12px] transition-colors',
                      isActive
                        ? 'border-[#0e7490] bg-[#0e7490] font-medium text-white shadow-xs'
                        : 'border-border bg-background text-foreground/80 hover:border-[#0e7490]/40',
                    )}
                  >
                    <button
                      type="button"
                      data-testid={`qisi-profile-preset-tab-${idx}`}
                      onClick={() => setActiveId(p.id)}
                      className="max-w-[190px] truncate text-left"
                    >
                      {p.label || `配置 ${idx + 1}`}
                    </button>
                    {presets.length > 1 ? (
                      <button
                        type="button"
                        aria-label={`删除 ${p.label}`}
                        onClick={() => handleRemovePreset(p.id)}
                        className={cn(
                          'ml-0.5 rounded p-0.5 transition-colors',
                          isActive
                            ? 'text-white/80 hover:bg-white/20 hover:text-white'
                            : 'text-muted-foreground hover:bg-destructive/10 hover:text-destructive',
                        )}
                      >
                        <Trash2 className="size-3" />
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Basic Info */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-foreground/85">称呼</label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="如：王老师"
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-[13px] outline-none focus:border-[#0e7490]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-foreground/85">学段</label>
              <div className="grid grid-cols-3 gap-1">
                {K12_STAGES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateActive({ stage: st })}
                    className={cn(
                      'h-[34px] rounded-lg border text-[12px] font-medium transition-colors',
                      stageKey === st
                        ? 'border-[#0e7490] bg-[#0e7490]/10 text-[#0e7490]'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-foreground/85">
                任教年级
              </label>
              <input
                value={activePreset.gradeLevel}
                onChange={(e) => updateActive({ gradeLevel: e.target.value })}
                placeholder="如：初二 / 高一"
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-[13px] outline-none focus:border-[#0e7490]"
              />
            </div>
          </div>

          {/* Subject with quick picks */}
          <div>
            <label className="mb-1 block text-[12px] font-medium text-foreground/85">
              任教学科
            </label>
            <input
              value={activePreset.subject}
              onChange={(e) => updateActive({ subject: e.target.value })}
              placeholder="如：初中物理、高中数学"
              className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-[13px] outline-none focus:border-[#0e7490]"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {SUBJECTS_BY_STAGE[stageKey].map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => updateActive({ subject: sub })}
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[11px] transition-colors',
                    activePreset.subject === sub
                      ? 'border-[#0e7490] bg-[#0e7490]/10 font-medium text-[#0e7490]'
                      : 'border-border/70 text-muted-foreground hover:border-[#0e7490]/40',
                  )}
                >
                  {sub}
                </button>
              ))}
            </div>
          </div>

          {/* Textbook Edition + Volume */}
          <div className="space-y-2.5 rounded-xl border border-[#0e7490]/20 bg-[#0e7490]/[0.03] p-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-foreground/85">
                  教材版本（可点选或输入校本/地方版）
                </label>
                <input
                  data-testid="qisi-profile-textbook-input"
                  value={activePreset.textbookVersion}
                  onChange={(e) => updateActive({ textbookVersion: e.target.value })}
                  placeholder="如：人教版（2024新版）、沪科版"
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-[13px] outline-none focus:border-[#0e7490]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-foreground/85">
                  当前授课册次（可选）
                </label>
                <input
                  data-testid="qisi-profile-volume-input"
                  value={activePreset.textbookVolume}
                  onChange={(e) => updateActive({ textbookVolume: e.target.value })}
                  placeholder="如：八年级下册 / 必修第一册"
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-[13px] outline-none focus:border-[#0e7490]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {editionSuggestions.map((ed) => (
                <button
                  key={ed}
                  type="button"
                  onClick={() => updateActive({ textbookVersion: ed })}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11px] transition-colors',
                    activePreset.textbookVersion === ed
                      ? 'border-[#0e7490] bg-[#0e7490]/10 font-medium text-[#0e7490]'
                      : 'border-border/70 bg-background text-muted-foreground hover:border-[#0e7490]/40',
                  )}
                >
                  {ed}
                </button>
              ))}
            </div>

            {volumeNodes.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">常用册次：</span>
                {volumeNodes.slice(0, 8).map((v) => (
                  <button
                    key={v.volume}
                    type="button"
                    onClick={() =>
                      updateActive({
                        textbookVolume: v.volume,
                        ...(v.gradeHint && !activePreset.gradeLevel ? { gradeLevel: v.gradeHint } : {}),
                      })
                    }
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-[11px] transition-colors',
                      activePreset.textbookVolume === v.volume
                        ? 'border-[#0e7490] bg-[#0e7490]/10 font-medium text-[#0e7490]'
                        : 'border-border/60 bg-background text-muted-foreground hover:border-[#0e7490]/40',
                    )}
                  >
                    {v.volume}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-foreground/85">
              班级学情画像（AI 会据此自动调整讲授坡度与例题难度）
            </label>
            <textarea
              rows={2}
              value={activePreset.classProfile}
              onChange={(e) => updateActive({ classProfile: e.target.value })}
              placeholder="例如：普通平行班，计算基础偏弱，喜欢生活实例，但面对抽象公式容易走神"
              className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-[12.5px] leading-relaxed outline-none focus:border-[#0e7490]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-foreground/85">
              授课风格与口播偏好
            </label>
            <input
              value={activePreset.teachingStyle}
              onChange={(e) => updateActive({ teachingStyle: e.target.value })}
              placeholder="例如：启发追问型，多给生活类比，少直接抛结论"
              className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-[13px] outline-none focus:border-[#0e7490]"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {STYLE_PRESETS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => updateActive({ teachingStyle: st })}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11px] transition-colors',
                    activePreset.teachingStyle === st
                      ? 'border-[#0e7490] bg-[#0e7490]/10 font-medium text-[#0e7490]'
                      : 'border-border/70 text-muted-foreground hover:border-[#0e7490]/40',
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border/60 pt-3">
            <span className="inline-flex items-center gap-1 text-[11.5px] text-muted-foreground">
              <Sparkles className="size-3 text-[#0e7490]" />
              自动同步至「我的教案」与 AI 备课对话引擎
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                disabled={saving}
                className="h-8 rounded-lg border border-border px-3 text-[12.5px] text-foreground/80 hover:bg-muted"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                data-testid="qisi-save-profile-btn"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0e7490] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#0b5e75] disabled:opacity-50"
              >
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                保存并启用
              </button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function useTeacherProfile() {
  const [profile, setProfile] = useState<TeacherProfile>(EMPTY_TEACHER_PROFILE);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(() => {
    fetch('/api/teacher-profile', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { profile?: TeacherProfile } | null) => {
        if (data?.profile) setProfile(data.profile);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    reload();
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<TeacherProfile>).detail;
      if (detail) setProfile(detail);
    };
    window.addEventListener(PROFILE_SYNC_EVENT, onSync);
    return () => window.removeEventListener(PROFILE_SYNC_EVENT, onSync);
  }, [reload]);

  const switchPreset = useCallback(
    async (presetId: string) => {
      const list = profile.presets ?? [];
      const target = list.find((p) => p.id === presetId);
      if (!target) return;
      const payload: Partial<TeacherProfile> = {
        ...profile,
        activePresetId: target.id,
        subject: target.subject,
        gradeLevel: target.gradeLevel,
        textbookVersion: target.textbookVersion,
        textbookVolume: target.textbookVolume,
        classProfile: target.classProfile,
        teachingStyle: target.teachingStyle,
      };
      const res = await fetch('/api/teacher-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { profile?: TeacherProfile };
      if (res.ok && data.profile) {
        setProfile(data.profile);
        broadcastProfileUpdate(data.profile);
        toast.success(`已切换授课配置：${target.label}`);
      }
    },
    [profile],
  );

  const summary = hasTeacherProfileContent(profile)
    ? [
        profile.gradeLevel,
        profile.subject,
        profile.textbookVersion?.replace(/（[^）]*）/g, ''),
        profile.textbookVolume,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return { profile, setProfile, loaded, summary, switchPreset, reload };
}
