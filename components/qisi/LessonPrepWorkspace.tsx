'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Layers,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { createWorkbenchSession } from '@/lib/workbench/session-store';
import {
  buildClassroomPromptFromLesson,
  exportLessonPlanMarkdown,
  type LessonPlanDraft,
  type LessonPlanRecord,
} from '@/lib/qisi/lesson-prep-types';
import { MathText } from './MathText';
import { LessonCustomBlocksSection } from './LessonBlockEditor';
import { exportLessonPlanDocx } from '@/lib/qisi/export-lesson-docx';
import { useTeacherProfile } from './TeacherProfileDialog';
import { TextbookInlinePicker, type TextbookValue } from './TextbookSelector';
import { SlideStyleChip, buildSlideStylePromptPrefix } from './SlideStyleControls';
import {
  ClassDifficultyChip,
  SectionAiRewriteTrigger,
  WordExportMenu,
  type RewriteSectionKey,
} from './LessonProductionControls';
import type {
  ClassDifficultyId,
  SchoolDocxTemplate,
  UploadedMaterialIntent,
  WordExportTemplateId,
} from '@/lib/qisi/k12-production-specs';
import type { SlideVisualThemePreference } from '@openmaic/generation/browser';
import {
  formatTextbookFullLabel,
  formatTextbookShortBadge,
  normalizeTextbookVersion,
} from '@/lib/qisi/textbook-catalog';
import { cn } from '@/lib/utils/cn';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

function difficultyBadge(level: '基础' | '进阶' | '拓展'): string {
  if (level === '基础') {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }
  if (level === '拓展') {
    return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }
  return 'border-[#0e7490]/30 bg-[#0e7490]/10 text-[#0e7490] dark:text-cyan-300';
}

const QUICK_TEMPLATES = [
  {
    label: '高中物理 · 受力分析',
    topic: '牛顿第二定律与斜面上物体的受力分析',
    subject: '高中物理',
    gradeLevel: '高一',
    durationMins: 45,
    notes: '重点突破“下滑力”迷思与上滑/下滑阶段摩擦力方向切换',
  },
  {
    label: '高中数学 · 导数单调性',
    topic: '利用导数研究函数的单调性与含参分类讨论',
    subject: '高中数学',
    gradeLevel: '高二',
    durationMins: 45,
    notes: '强调定义域优先与极值点边界验证，避免机械套步骤',
  },
  {
    label: '初中英语 · 宾语从句',
    topic: '宾语从句的语序、时态呼应与真实语境表达',
    subject: '初中英语',
    gradeLevel: '初二',
    durationMins: 40,
    notes: '纠正陈述语序倒装错误与主过从过例外（客观真理）',
  },
  {
    label: '大学计算机 · 动态规划',
    topic: '动态规划状态定义、无后效性与 0-1 背包优化',
    subject: '计算机科学',
    gradeLevel: '大学本科',
    durationMins: 50,
    notes: '引导学生从暴力递归到记忆化搜索再到状态转移方程的思维跃迁',
  },
] as const;

type DetailTab = 'overview' | 'differentiation';

export function LessonPrepWorkspace() {
  const [plans, setPlans] = useState<LessonPlanRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [coursewareThemePref, setCoursewareThemePref] =
    useState<SlideVisualThemePreference>('auto');

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [topic, setTopic] = useState('');
  const [subject, setSubject] = useState('高中物理');
  const [gradeLevel, setGradeLevel] = useState('高一');
  const [durationMins, setDurationMins] = useState(45);
  const [createTextbook, setCreateTextbook] = useState<TextbookValue>({
    textbookVersion: '',
    textbookVolume: '',
    textbookChapter: '',
  });
  const [notes, setNotes] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [createDifficulty, setCreateDifficulty] = useState<ClassDifficultyId>('standard');
  const [materialIntent, setMaterialIntent] = useState<UploadedMaterialIntent>('textbook_page');
  const [pastedImageDataUrl, setPastedImageDataUrl] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Per-section AI local rewrite non-destructive preview state
  const [pendingRewrite, setPendingRewrite] = useState<{
    section: RewriteSectionKey;
    preview: unknown;
    summary: string;
  } | null>(null);
  const [applyingRewrite, setApplyingRewrite] = useState(false);
  const [schoolTemplate, setSchoolTemplate] = useState<SchoolDocxTemplate | null>(null);

  // Cross-edition adaptation modal state (同课异构 · 一键换版本重构)
  const [adaptOpen, setAdaptOpen] = useState(false);
  const [adaptTextbook, setAdaptTextbook] = useState<TextbookValue>({
    textbookVersion: '',
    textbookVolume: '',
    textbookChapter: '',
  });
  const [adaptNotes, setAdaptNotes] = useState('');
  const [adapting, setAdapting] = useState(false);

  // Inline edit state
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState<LessonPlanDraft | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Launch classroom state
  const [launching, setLaunching] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [creatingBlank, setCreatingBlank] = useState(false);
  const { profile: teacherProfile } = useTeacherProfile();

  useEffect(() => {
    if (teacherProfile.subject) setSubject(teacherProfile.subject);
    if (teacherProfile.gradeLevel) setGradeLevel(teacherProfile.gradeLevel);
    if (teacherProfile.classDifficulty) setCreateDifficulty(teacherProfile.classDifficulty);
    if (teacherProfile.schoolTemplate !== undefined) {
      setSchoolTemplate(teacherProfile.schoolTemplate ?? null);
    }
    if (teacherProfile.textbookVersion || teacherProfile.textbookVolume) {
      setCreateTextbook((prev) => ({
        ...prev,
        textbookVersion: teacherProfile.textbookVersion || prev.textbookVersion,
        textbookVolume: teacherProfile.textbookVolume || '',
      }));
    }
  }, [
    teacherProfile.activePresetId,
    teacherProfile.classDifficulty,
    teacherProfile.schoolTemplate,
    teacherProfile.subject,
    teacherProfile.gradeLevel,
    teacherProfile.textbookVersion,
    teacherProfile.textbookVolume,
  ]);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadPlans = useCallback(async (preferredId?: string) => {
    setLoadingList(true);
    try {
      const res = await fetch('/api/lesson-prep', { cache: 'no-store' });
      const data = (await res.json()) as { plans?: LessonPlanRecord[]; error?: string };
      if (!res.ok) throw new Error(data.error || '加载教案列表失败');
      const items = data.plans ?? [];
      setPlans(items);
      setSelectedId((prev) => {
        if (preferredId && items.some((p) => p.id === preferredId)) return preferredId;
        if (prev && items.some((p) => p.id === prev)) return prev;
        return items[0]?.id ?? null;
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载备课列表失败');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    const syncFromUrl = () => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      if (params.get('new') === '1') {
        setCreateOpen(true);
      }
      const targetPlan = params.get('plan');
      void loadPlans(targetPlan || undefined);
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [loadPlans]);

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return plans;
    return plans.filter((p) =>
      `${p.title} ${p.subject} ${p.gradeLevel} ${p.textbookVersion ?? ''} ${p.textbookVolume ?? ''} ${p.textbookChapter ?? ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [plans, searchQuery]);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === selectedId) ?? plans[0] ?? null,
    [plans, selectedId],
  );

  const startEditing = () => {
    if (!activePlan) return;
    setEditDraft({
      title: activePlan.title,
      subject: activePlan.subject,
      gradeLevel: activePlan.gradeLevel,
      durationMins: activePlan.durationMins,
      textbookVersion: normalizeTextbookVersion(activePlan.textbookVersion),
      textbookVolume: activePlan.textbookVolume ?? '',
      textbookChapter: activePlan.textbookChapter ?? '',
      sourceMaterial: activePlan.sourceMaterial,
      learningObjectives: [...activePlan.learningObjectives],
      subskills: activePlan.subskills.map((s) => ({ ...s })),
      lessonStages: activePlan.lessonStages.map((s) => ({ ...s })),
      differentiation: {
        foundation: { ...activePlan.differentiation.foundation },
        standard: { ...activePlan.differentiation.standard },
        advanced: { ...activePlan.differentiation.advanced },
      },
      socraticGuidelines: activePlan.socraticGuidelines,
      customBlocks: (activePlan.customBlocks ?? []).map((b) => ({
        ...b,
        items: b.items?.map((it) => ({ ...it })),
        columns: b.columns ? [...b.columns] : undefined,
        rows: b.rows?.map((r) => [...r]),
      })),
    });
    setEditing(true);
  };

  const handleQuickToggleChecklist = async (blockId: string, itemId: string) => {
    if (!activePlan) return;
    const nextBlocks = (activePlan.customBlocks ?? []).map((blk) => {
      if (blk.id !== blockId) return blk;
      return {
        ...blk,
        items: (blk.items ?? []).map((it) =>
          it.id === itemId ? { ...it, checked: !it.checked } : it,
        ),
      };
    });
    setPlans((prev) =>
      prev.map((p) => (p.id === activePlan.id ? { ...p, customBlocks: nextBlocks } : p)),
    );
    try {
      await fetch(`/api/lesson-prep/${activePlan.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customBlocks: nextBlocks }),
      });
    } catch {
      toast.error('清单勾选保存失败');
    }
  };

  const cancelEditing = () => {
    setEditing(false);
    setEditDraft(null);
  };

  const saveEdit = async () => {
    if (!activePlan || !editDraft) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/lesson-prep/${activePlan.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editDraft),
      });
      const data = (await res.json()) as { plan?: LessonPlanRecord; forked?: boolean; error?: string };
      if (!res.ok || !data.plan) throw new Error(data.error || '保存失败');
      if (data.forked) {
        setPlans((prev) => [data.plan!, ...prev]);
        setSelectedId(data.plan.id);
        toast.success('已基于示例模板创建您的个人副本并保存');
      } else {
        setPlans((prev) => prev.map((p) => (p.id === data.plan!.id ? data.plan! : p)));
        toast.success('教案修改已保存');
      }
      setEditing(false);
      setEditDraft(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存教案失败');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      toast.error('请先填写本节课的核心课题');
      return;
    }
    setGenerating(true);
    try {
      let res: Response;
      if (uploadFile) {
        const form = new FormData();
        form.append('topic', topic.trim());
        form.append('subject', subject.trim() || '综合学科');
        form.append('gradeLevel', gradeLevel.trim() || '通用学段');
        form.append('durationMins', String(durationMins));
        form.append('textbookVersion', createTextbook.textbookVersion.trim());
        form.append('textbookVolume', createTextbook.textbookVolume.trim());
        form.append('textbookChapter', createTextbook.textbookChapter.trim());
        form.append('classDifficulty', createDifficulty);
        form.append('materialIntent', materialIntent);
        form.append('notes', notes.trim());
        form.append('file', uploadFile);
        if (pastedImageDataUrl) {
          form.append('pastedImageDataUrl', pastedImageDataUrl);
        }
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
            textbookVersion: createTextbook.textbookVersion.trim(),
            textbookVolume: createTextbook.textbookVolume.trim(),
            textbookChapter: createTextbook.textbookChapter.trim(),
            classDifficulty: createDifficulty,
            materialIntent,
            pastedImageDataUrl: pastedImageDataUrl || undefined,
            notes: notes.trim(),
          }),
        });
      }
      const data = (await res.json()) as { plan?: LessonPlanRecord; error?: string };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || 'AI 生成教案失败');
      }
      setPlans((prev) => [data.plan!, ...prev]);
      setSelectedId(data.plan.id);
      setActiveTab('overview');
      setEditing(false);
      setCreateOpen(false);
      setTopic('');
      setNotes('');
      setUploadFile(null);
      setPastedImageDataUrl('');
      toast.success('结构化教案已生成并保存');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '生成教案失败');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`确认删除教案「${title}」吗？此操作不可撤销。`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/lesson-prep/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('删除教案失败');
      setPlans((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (selectedId === id) {
          setSelectedId(next[0]?.id ?? null);
          setEditing(false);
        }
        return next;
      });
      toast.success('教案已删除');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除教案失败');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportMarkdown = () => {
    if (!activePlan) return;
    const md = exportLessonPlanMarkdown(activePlan);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePlan.title.replace(/[\\/:*?"<>|]/g, '_')}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('已导出 Markdown 教案文件');
  };

  const handleCreateBlank = async () => {
    if (creatingBlank) return;
    setCreatingBlank(true);
    try {
      const blankDraft: LessonPlanDraft = {
        title: '未命名教案（点击修改课题）',
        subject: teacherProfile.subject || '通用学科',
        gradeLevel: teacherProfile.gradeLevel || '初中/高中',
        durationMins: 45,
        textbookVersion: normalizeTextbookVersion(teacherProfile.textbookVersion),
        textbookVolume: teacherProfile.textbookVolume || '',
        textbookChapter: '',
        learningObjectives: ['在此填写本节课核心学习目标 1'],
        subskills: [
          {
            id: `sk-${Date.now().toString(36)}`,
            name: '核心知识点 1',
            difficulty: '基础',
            coreConcept: '简述核心概念与方法要点',
            commonMisconception: '记录学生常见易错点',
            hingeQuestion: '设计一句暴露迷思的启发式追问',
          },
        ],
        lessonStages: [
          {
            stage: '情境导入',
            duration: '8 分钟',
            teacherAction: '结合生活情境抛出问题，激发探究兴趣',
            studentActivity: '观察现象并提出初步猜想',
            keyQuestion: '为什么会出现这个现象？',
          },
          {
            stage: '新知探究与例题精讲',
            duration: '22 分钟',
            teacherAction: '分层拆解核心原理，结合典例示范规范步骤',
            studentActivity: '独立思考并完成随堂例题演练',
            keyQuestion: '这一步转化最容易忽略的条件是什么？',
          },
          {
            stage: '总结与分层巩固',
            duration: '15 分钟',
            teacherAction: '引导学生口诀小结，布置分层巩固练习',
            studentActivity: '自主总结易错清单并完成课堂检测',
            keyQuestion: '如果让你提醒同桌避开一个坑，你会说什么？',
          },
        ],
        differentiation: {
          foundation: { target: '基础薄弱层', scaffold: '提供步骤提示卡与示范例题', task: '完成基础巩固题' },
          standard: { target: '中等达标层', scaffold: '半开放思维导图支架', task: '独立完成核心变式题' },
          advanced: { target: '拓展提升层', scaffold: '撤除提示卡，鼓励跨情境迁移', task: '挑战综合拓展题' },
        },
        socraticGuidelines: '1. 先追问思路再给提示，不直接抛标准答案。\n2. 遇到典型错误先让学生对比反例自行发现矛盾。',
        customBlocks: [],
      };
      const res = await fetch('/api/lesson-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'manual', draft: blankDraft }),
      });
      const data = (await res.json()) as { plan?: LessonPlanRecord; error?: string };
      if (!res.ok || !data.plan) throw new Error(data.error || '创建空白教案失败');
      setPlans((prev) => [data.plan!, ...prev]);
      setSelectedId(data.plan.id);
      setActiveTab('overview');
      setEditDraft({
        title: data.plan.title,
        subject: data.plan.subject,
        gradeLevel: data.plan.gradeLevel,
        durationMins: data.plan.durationMins,
        textbookVersion: normalizeTextbookVersion(data.plan.textbookVersion),
        textbookVolume: data.plan.textbookVolume ?? '',
        textbookChapter: data.plan.textbookChapter ?? '',
        sourceMaterial: data.plan.sourceMaterial,
        learningObjectives: [...data.plan.learningObjectives],
        subskills: data.plan.subskills.map((s) => ({ ...s })),
        lessonStages: data.plan.lessonStages.map((s) => ({ ...s })),
        differentiation: {
          foundation: { ...data.plan.differentiation.foundation },
          standard: { ...data.plan.differentiation.standard },
          advanced: { ...data.plan.differentiation.advanced },
        },
        socraticGuidelines: data.plan.socraticGuidelines,
        customBlocks: [],
      });
      setEditing(true);
      toast.success('已创建空白教案，可直接增删模块与添加教学控件');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建空白教案失败');
    } finally {
      setCreatingBlank(false);
    }
  };

  const openAdaptModal = () => {
    if (!activePlan) return;
    setAdaptTextbook({
      textbookVersion: '',
      textbookVolume: activePlan.textbookVolume ?? '',
      textbookChapter: activePlan.textbookChapter ?? '',
    });
    setAdaptNotes('');
    setAdaptOpen(true);
  };

  const handleAdaptTextbook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || adapting) return;
    if (!adaptTextbook.textbookVersion.trim()) {
      toast.error('请先选择或输入目标教材版本');
      return;
    }
    setAdapting(true);
    try {
      const res = await fetch(`/api/lesson-prep/${encodeURIComponent(activePlan.id)}/adapt-textbook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textbookVersion: adaptTextbook.textbookVersion.trim(),
          textbookVolume: adaptTextbook.textbookVolume.trim(),
          textbookChapter: adaptTextbook.textbookChapter.trim(),
          notes: adaptNotes.trim(),
        }),
      });
      const data = (await res.json()) as { plan?: LessonPlanRecord; error?: string };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || '同课异构换版本重构失败');
      }
      setPlans((prev) => [data.plan!, ...prev]);
      setSelectedId(data.plan.id);
      setActiveTab('overview');
      setAdaptOpen(false);
      toast.success(`已完成「${data.plan.textbookVersion}」同课异构重构，原教案保留未动`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '换版本重构失败');
    } finally {
      setAdapting(false);
    }
  };

  const handleExportDocx = async (templateId: WordExportTemplateId = 'standard_table') => {
    if (!activePlan || exportingDocx) return;
    setExportingDocx(true);
    try {
      await exportLessonPlanDocx(activePlan, {
        templateId,
        schoolTemplate,
      });
      void fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'lesson_exported_docx',
          payload: { planId: activePlan.id, templateId },
        }),
      }).catch(() => {});
      toast.success('已导出带 Word 原生数学公式的教案 (.docx)，可直接打印或提交教务处');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出 Word 失败');
    } finally {
      setExportingDocx(false);
    }
  };

  const handleApplyPendingRewrite = async () => {
    if (!activePlan || !pendingRewrite || applyingRewrite) return;
    setApplyingRewrite(true);
    try {
      const res = await fetch(`/api/lesson-prep/${activePlan.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          [pendingRewrite.section]: pendingRewrite.preview,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        plan?: LessonPlanRecord;
        error?: string;
      };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || '采纳局部改写失败');
      }
      setPlans((prev) => {
        const exists = prev.some((p) => p.id === data.plan!.id);
        return exists
          ? prev.map((p) => (p.id === data.plan!.id ? data.plan! : p))
          : [data.plan!, ...prev];
      });
      setSelectedId(data.plan.id);
      setPendingRewrite(null);
      toast.success('已采纳 AI 局部改写并自动保存');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '采纳失败');
    } finally {
      setApplyingRewrite(false);
    }
  };

  const handleLaunchClassroom = async () => {
    if (!activePlan || launching) return;
    setLaunching(true);
    try {
      const stylePrefix = buildSlideStylePromptPrefix(coursewareThemePref);
      const prompt = `${stylePrefix}${buildClassroomPromptFromLesson(activePlan)}`;
      const session = await createWorkbenchSession({ prompt });
      // Persist two-way link between this lesson plan and its courseware session
      await fetch(`/api/lesson-prep/${activePlan.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ linkedSessionId: session.id }),
      }).catch(() => {});
      void fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'courseware_launched_from_lesson', payload: { planId: activePlan.id } }),
      }).catch(() => {});
      toast.success('已根据定稿教案启动课件与逐字授课稿生成');
      window.location.assign(`/workspace?session=${encodeURIComponent(session.id)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '启动备课课件生成失败');
      setLaunching(false);
    }
  };

  const applyTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    setTopic(tpl.topic);
    setSubject(tpl.subject);
    setGradeLevel(tpl.gradeLevel);
    setDurationMins(tpl.durationMins);
    setNotes(tpl.notes);
  };

  return (
    <div
      data-testid="qisi-lesson-prep-workspace"
      className="flex h-full min-h-0 w-full flex-1 overflow-hidden bg-background text-foreground"
    >
      {/* Left Sidebar: Saved Lesson Plans */}
      <aside className="flex w-[280px] shrink-0 flex-col overflow-hidden border-r border-border/60 bg-muted/20">
        <div className="shrink-0 border-b border-border/50 px-3.5 py-4">
          <div>
            <h2 className="text-[14px] font-semibold tracking-tight text-foreground">我的教案</h2>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">教研沉淀 · 与对话实时互通</p>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="qisi-lesson-new-btn"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-[#0e7490] px-2.5 text-[12px] font-medium text-white shadow-xs transition-colors hover:bg-[#0b5e75]"
            >
              <Plus className="size-3.5 shrink-0" aria-hidden="true" />
              AI 智能备课
            </button>
            <button
              type="button"
              data-testid="qisi-lesson-blank-btn"
              onClick={() => void handleCreateBlank()}
              disabled={creatingBlank}
              title="不调 AI，直接手动创建空白教案并自由拼装组件"
              className="inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-border bg-background px-2.5 text-[12px] font-medium text-foreground/85 transition-colors hover:bg-muted disabled:opacity-50"
            >
              {creatingBlank ? (
                <Loader2 className="size-3 shrink-0 animate-spin" />
              ) : (
                <FileText className="size-3 shrink-0" />
              )}
              空白教案
            </button>
          </div>
        </div>

        <div className="px-3 py-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/70"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="筛选课题、学科或教材版本…"
              className="h-8 w-full rounded-lg border border-border/60 bg-background pl-8 pr-2.5 text-[12.5px] outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-[#0e7490]/50"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          {loadingList ? (
            <div className="flex items-center justify-center py-12 text-[12.5px] text-muted-foreground">
              <Loader2 className="mr-2 size-3.5 animate-spin" />
              正在加载教案库…
            </div>
          ) : filteredPlans.length === 0 ? (
            <div className="px-3 py-10 text-center text-[12.5px] text-muted-foreground">
              暂无匹配教案，点击上方「AI 智能备课」或「空白教案」快速开始。
            </div>
          ) : (
            <div className="space-y-1">
              {filteredPlans.map((plan) => {
                const isSelected = activePlan?.id === plan.id;
                return (
                  <div
                    key={plan.id}
                    onClick={() => {
                      if (editing) cancelEditing();
                      setSelectedId(plan.id);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (editing) cancelEditing();
                        setSelectedId(plan.id);
                      }
                    }}
                    className={cn(
                      'group relative flex cursor-pointer flex-col gap-1 rounded-xl px-3 py-2.5 transition-colors',
                      isSelected
                        ? 'bg-background text-foreground shadow-xs ring-1 ring-border/80'
                        : 'text-foreground/80 hover:bg-background/60',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2 text-[13px] font-medium leading-snug">
                        {plan.title}
                      </span>
                      {plan.isTemplate ? (
                        <span
                          data-testid="qisi-template-badge"
                          title="系统内置示例模板，编辑保存后将自动生成您的专属副本"
                          className="mt-0.5 shrink-0 whitespace-nowrap rounded-md border border-[#0e7490]/25 bg-[#0e7490]/10 px-1.5 py-0.5 text-[10.5px] font-medium text-[#0e7490]"
                        >
                          模板
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`删除 ${plan.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDelete(plan.id, plan.title);
                          }}
                          disabled={deletingId === plan.id}
                          className="mt-0.5 shrink-0 rounded p-1 text-muted-foreground/50 opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="rounded bg-[#0e7490]/10 px-1.5 py-0.5 font-medium text-[#0e7490] dark:text-cyan-300">
                        {formatTextbookShortBadge(plan)}
                      </span>
                      <span>{plan.subject}</span>
                      <span>·</span>
                      <span>{plan.gradeLevel}</span>
                      <span>·</span>
                      <span>{plan.durationMins} 分钟</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
        {!activePlan ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl border border-border/70 bg-muted/40">
              <BookOpen className="size-5 text-muted-foreground" />
            </div>
            <div className="max-w-sm space-y-1.5">
              <h3 className="text-[16px] font-semibold">开始您的第一份智能教案</h3>
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                输入课题或上传 PDF/讲义，Qisi AI 将为您拆解子技能图谱、迷思概念与三层差异化脚手架，并支持一键生成备课课件。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0e7490] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#0b5e75]"
            >
              <Sparkles className="size-3.5" />
              新建 AI 备课
            </button>
          </div>
        ) : (
          <>
            {/* Top Sticky Header */}
            <header className="shrink-0 border-b border-border/60 bg-background/95 px-6 py-4 backdrop-blur-xs sm:px-8">
              <div className="mx-auto flex max-w-[920px] flex-col gap-3">
                <div className="w-full min-w-0 space-y-1.5">
                  {editing && editDraft ? (
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      <input
                        type="text"
                        value={editDraft.subject}
                        onChange={(e) => setEditDraft({ ...editDraft, subject: e.target.value })}
                        placeholder="学科"
                        className="w-24 rounded-md border border-border bg-background px-2 py-0.5 text-[12px] font-medium outline-none focus:border-[#0e7490]"
                      />
                      <input
                        type="text"
                        value={editDraft.gradeLevel}
                        onChange={(e) => setEditDraft({ ...editDraft, gradeLevel: e.target.value })}
                        placeholder="学段/年级"
                        className="w-28 rounded-md border border-border bg-background px-2 py-0.5 text-[12px] outline-none focus:border-[#0e7490]"
                      />
                      <label className="inline-flex items-center gap-1 text-muted-foreground">
                        <Clock className="size-3" />
                        <input
                          type="number"
                          min={10}
                          max={240}
                          value={editDraft.durationMins}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              durationMins: Math.max(10, Number(e.target.value) || 45),
                            })
                          }
                          className="w-16 rounded-md border border-border bg-background px-2 py-0.5 text-[12px] text-foreground outline-none focus:border-[#0e7490]"
                        />
                        <span>分钟</span>
                      </label>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-muted-foreground">
                      <span
                        data-testid="qisi-detail-textbook-badge"
                        className="inline-flex max-w-full items-center gap-1 rounded-md border border-[#0e7490]/30 bg-[#0e7490]/10 px-2 py-0.5 font-medium leading-snug text-[#0e7490] dark:text-cyan-300"
                      >
                        <BookOpen className="size-3 shrink-0" />
                        <span className="truncate">{formatTextbookFullLabel(activePlan)}</span>
                      </span>
                      <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 font-medium text-foreground/80">
                        {activePlan.subject}
                      </span>
                      <span>{activePlan.gradeLevel}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" />
                        {activePlan.durationMins} 分钟
                      </span>
                      <span>·</span>
                      <span>{activePlan.subskills.length} 个子技能</span>
                      {(activePlan.customBlocks?.length ?? 0) > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-[#0e7490] dark:text-cyan-400">
                            {activePlan.customBlocks.length} 个扩展组件
                          </span>
                        </>
                      )}
                    </div>
                  )}
                  {editing && editDraft ? (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={editDraft.title}
                        onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                        className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-[19px] font-semibold tracking-tight outline-none focus:border-[#0e7490]"
                      />
                      <TextbookInlinePicker
                        subject={editDraft.subject}
                        gradeLevel={editDraft.gradeLevel}
                        value={{
                          textbookVersion: editDraft.textbookVersion ?? '',
                          textbookVolume: editDraft.textbookVolume ?? '',
                          textbookChapter: editDraft.textbookChapter ?? '',
                        }}
                        onChange={(tb) =>
                          setEditDraft({
                            ...editDraft,
                            textbookVersion: tb.textbookVersion,
                            textbookVolume: tb.textbookVolume,
                            textbookChapter: tb.textbookChapter,
                          })
                        }
                        compact
                        testIdPrefix="qisi-edit-textbook"
                      />
                    </div>
                  ) : (
                    <h1 className="text-[21px] font-semibold tracking-tight text-foreground">
                      {activePlan.title}
                    </h1>
                  )}
                </div>

                <div className="flex w-full flex-wrap items-center gap-2">
                  {editing ? (
                    <>
                      <button
                        type="button"
                        onClick={cancelEditing}
                        disabled={savingEdit}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-background px-3 text-[12.5px] font-medium text-foreground/80 transition-colors hover:bg-muted"
                      >
                        <X className="size-3.5" />
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => void saveEdit()}
                        disabled={savingEdit}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-3.5 text-[12.5px] font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        {savingEdit ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Check className="size-3.5" />
                        )}
                        保存教案
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={startEditing}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-background px-3 text-[12.5px] font-medium text-foreground/85 transition-colors hover:bg-muted"
                      >
                        <Pencil className="size-3.5" />
                        编辑
                      </button>
                      <button
                        type="button"
                        data-testid="qisi-adapt-textbook-btn"
                        onClick={openAdaptModal}
                        title="同课异构：按另一版 K12 教材的实验、编排与术语重构一份新教案"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-background px-3 text-[12.5px] font-medium text-foreground/85 transition-colors hover:border-[#0e7490]/50 hover:text-[#0e7490]"
                      >
                        <RefreshCw className="size-3.5" />
                        换版本重构
                      </button>
                      <WordExportMenu
                        schoolTemplate={schoolTemplate}
                        exporting={exportingDocx}
                        onExport={(tplId) => void handleExportDocx(tplId)}
                        onSchoolTemplateUpdated={setSchoolTemplate}
                      />
                      <button
                        type="button"
                        onClick={handleExportMarkdown}
                        title="导出 Markdown 源码"
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-border/80 bg-background px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <Download className="size-3.5" />
                        MD
                      </button>
                      {activePlan.linkedSessionId && (
                        <button
                          type="button"
                          data-testid="qisi-open-linked-courseware"
                          onClick={() =>
                            window.location.assign(
                              `/workspace?session=${encodeURIComponent(activePlan.linkedSessionId!)}`,
                            )
                          }
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-600/30 bg-emerald-500/10 px-3 text-[12.5px] font-medium text-emerald-700 transition-colors hover:bg-emerald-500/15 dark:text-emerald-300"
                        >
                          <ExternalLink className="size-3.5" />
                          查看关联课件
                        </button>
                      )}
                      <div className="flex items-center gap-2 lg:ml-auto">
                        <SlideStyleChip
                          value={coursewareThemePref}
                          onChange={setCoursewareThemePref}
                          disabled={launching}
                          compact
                          testId="qisi-lesson-style-chip"
                        />
                        <button
                          type="button"
                          data-testid="qisi-launch-classroom-btn"
                          onClick={() => void handleLaunchClassroom()}
                          disabled={launching}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0e7490] px-4 text-[12.5px] font-medium text-white shadow-xs transition-colors hover:bg-[#0b5e75] disabled:opacity-60"
                        >
                          {launching ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Play className="size-3.5 fill-current" />
                          )}
                          以此教案一键生成备课课件
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Clean Underline Tabs */}
              <div className="mx-auto mt-4 flex max-w-[920px] items-center gap-6 border-b border-transparent">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className={cn(
                    'relative pb-2 text-[13px] font-medium transition-colors',
                    activeTab === 'overview'
                      ? 'text-foreground after:absolute after:inset-x-0 after:-bottom-[21px] after:h-[2px] after:bg-[#0e7490]'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  教案与子技能图谱
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('differentiation')}
                  className={cn(
                    'relative pb-2 text-[13px] font-medium transition-colors',
                    activeTab === 'differentiation'
                      ? 'text-foreground after:absolute after:inset-x-0 after:-bottom-[21px] after:h-[2px] after:bg-[#0e7490]'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  差异化脚手架与启发守则
                </button>
              </div>
            </header>

            {/* Scrollable Body */}
            <div className="min-h-0 flex-1 overflow-y-auto px-8 py-7">
              <div className="mx-auto max-w-[920px] space-y-8 pb-16">
                {pendingRewrite ? (
                  <div
                    data-testid="qisi-rewrite-preview-banner"
                    className="rounded-xl border border-amber-400/50 bg-amber-50/90 p-4 shadow-xs dark:border-amber-500/40 dark:bg-amber-950/30"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[13px] font-semibold text-amber-900 dark:text-amber-200">
                        ✨ AI 局部改写预览：{pendingRewrite.summary}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingRewrite(null)}
                          className="h-8 rounded-lg border border-border bg-background px-3 text-[12px] font-medium text-foreground hover:bg-muted"
                        >
                          放弃撤销
                        </button>
                        <button
                          type="button"
                          data-testid="qisi-rewrite-accept-btn"
                          disabled={applyingRewrite}
                          onClick={() => void handleApplyPendingRewrite()}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0e7490] px-3.5 text-[12px] font-medium text-white hover:bg-[#0b5e75] disabled:opacity-60"
                        >
                          {applyingRewrite ? <Loader2 className="size-3.5 animate-spin" /> : null}
                          采纳替换
                        </button>
                      </div>
                    </div>
                    <pre className="mt-2.5 max-h-[220px] overflow-y-auto whitespace-pre-wrap rounded-lg border border-amber-200/70 bg-background/90 p-3 font-sans text-[12.5px] leading-relaxed text-foreground">
                      {typeof pendingRewrite.preview === 'string'
                        ? pendingRewrite.preview
                        : JSON.stringify(pendingRewrite.preview, null, 2)}
                    </pre>
                  </div>
                ) : null}

                {activeTab === 'overview' ? (
                  <>
                    {/* Section 1: Learning Objectives (Full Add / Delete / Reorder / Edit) */}
                    <section className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                          核心学习目标
                        </h2>
                        <div className="flex items-center gap-2">
                          {!editing && activePlan ? (
                            <SectionAiRewriteTrigger
                              planId={activePlan.id}
                              section="learningObjectives"
                              onPreviewReady={setPendingRewrite}
                            />
                          ) : null}
                          {editing && editDraft && (
                            <button
                              type="button"
                              data-testid="qisi-add-objective-btn"
                              onClick={() =>
                                setEditDraft({
                                  ...editDraft,
                                  learningObjectives: [...editDraft.learningObjectives, ''],
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-[#0e7490]/35 bg-[#0e7490]/[0.06] px-2.5 py-1 text-[12px] font-medium text-[#0e7490] transition-colors hover:bg-[#0e7490]/12 dark:text-cyan-300"
                            >
                              <Plus className="size-3.5" /> 添加目标
                            </button>
                          )}
                        </div>
                      </div>
                      {editing && editDraft ? (
                        <div className="space-y-2">
                          {editDraft.learningObjectives.map((obj, idx) => (
                            <div key={idx} className="flex items-start gap-2">
                              <span className="mt-2.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
                                {idx + 1}
                              </span>
                              <textarea
                                rows={2}
                                value={obj}
                                placeholder="输入可观察、可评估的学习目标…"
                                onChange={(e) => {
                                  const next = [...editDraft.learningObjectives];
                                  next[idx] = e.target.value;
                                  setEditDraft({ ...editDraft, learningObjectives: next });
                                }}
                                className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-[13.5px] leading-relaxed outline-none focus:border-[#0e7490]"
                              />
                              <div className="flex shrink-0 flex-col gap-1 pt-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  title="上移目标"
                                  onClick={() => {
                                    const next = [...editDraft.learningObjectives];
                                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                    setEditDraft({ ...editDraft, learningObjectives: next });
                                  }}
                                  className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:opacity-30"
                                >
                                  <ArrowUp className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === editDraft.learningObjectives.length - 1}
                                  title="下移目标"
                                  onClick={() => {
                                    const next = [...editDraft.learningObjectives];
                                    [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                    setEditDraft({ ...editDraft, learningObjectives: next });
                                  }}
                                  className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:opacity-30"
                                >
                                  <ArrowDown className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="删除目标"
                                  onClick={() =>
                                    setEditDraft({
                                      ...editDraft,
                                      learningObjectives: editDraft.learningObjectives.filter(
                                        (_, i) => i !== idx,
                                      ),
                                    })
                                  }
                                  className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                          {editDraft.learningObjectives.length === 0 && (
                            <p className="rounded-lg border border-dashed border-border p-4 text-center text-[12.5px] text-muted-foreground">
                              暂无学习目标，请点击右上角「+ 添加目标」
                            </p>
                          )}
                        </div>
                      ) : (
                        <ol className="space-y-2 rounded-xl border border-border/60 bg-card/50 p-5">
                          {activePlan.learningObjectives.map((obj, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-3 text-[14px] leading-relaxed text-foreground/90"
                            >
                              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
                                {idx + 1}
                              </span>
                              <MathText text={obj} />
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>

                    {/* Section 2: Subskills & Misconceptions (Full Add / Delete / Reorder / Difficulty Edit) */}
                    <section className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                          子技能图谱 · 迷思诊断 · 枢纽追问
                        </h2>
                        {!editing && activePlan ? (
                          <SectionAiRewriteTrigger
                            planId={activePlan.id}
                            section="subskills"
                            onPreviewReady={setPendingRewrite}
                          />
                        ) : null}
                        {editing && editDraft ? (
                          <button
                            type="button"
                            data-testid="qisi-add-subskill-btn"
                            onClick={() =>
                              setEditDraft({
                                ...editDraft,
                                subskills: [
                                  ...editDraft.subskills,
                                  {
                                    id: `sk-${Date.now().toString(36)}`,
                                    name: '新子技能模块',
                                    difficulty: '进阶',
                                    coreConcept: '',
                                    commonMisconception: '',
                                    hingeQuestion: '',
                                  },
                                ],
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[#0e7490]/35 bg-[#0e7490]/[0.06] px-2.5 py-1 text-[12px] font-medium text-[#0e7490] transition-colors hover:bg-[#0e7490]/12 dark:text-cyan-300"
                          >
                            <Plus className="size-3.5" /> 添加子技能
                          </button>
                        ) : (
                          <span className="text-[12px] text-muted-foreground">
                            教师逐字授课稿将针对以上高频迷思重点拆解与点拨
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {(editing && editDraft ? editDraft.subskills : activePlan.subskills).map(
                          (skill, idx) => (
                            <div
                              key={skill.id || idx}
                              className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-5 transition-colors hover:border-border"
                            >
                              <div className="flex items-center justify-between gap-2">
                                {editing && editDraft ? (
                                  <input
                                    type="text"
                                    value={skill.name}
                                    placeholder="子技能名称"
                                    onChange={(e) => {
                                      const next = [...editDraft.subskills];
                                      next[idx] = { ...skill, name: e.target.value };
                                      setEditDraft({ ...editDraft, subskills: next });
                                    }}
                                    className="min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 py-1 text-[14px] font-semibold outline-none focus:border-[#0e7490]"
                                  />
                                ) : (
                                  <h3 className="text-[15px] font-semibold text-foreground">
                                    {idx + 1}. {skill.name}
                                  </h3>
                                )}
                                <div className="flex shrink-0 items-center gap-1">
                                  {editing && editDraft ? (
                                    <>
                                      <select
                                        value={skill.difficulty}
                                        onChange={(e) => {
                                          const next = [...editDraft.subskills];
                                          next[idx] = {
                                            ...skill,
                                            difficulty: e.target.value as '基础' | '进阶' | '拓展',
                                          };
                                          setEditDraft({ ...editDraft, subskills: next });
                                        }}
                                        className="rounded-md border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium outline-none focus:border-[#0e7490]"
                                      >
                                        <option value="基础">基础</option>
                                        <option value="进阶">进阶</option>
                                        <option value="拓展">拓展</option>
                                      </select>
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        title="前移"
                                        onClick={() => {
                                          const next = [...editDraft.subskills];
                                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                          setEditDraft({ ...editDraft, subskills: next });
                                        }}
                                        className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:opacity-30"
                                      >
                                        <ArrowUp className="size-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === editDraft.subskills.length - 1}
                                        title="后移"
                                        onClick={() => {
                                          const next = [...editDraft.subskills];
                                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                          setEditDraft({ ...editDraft, subskills: next });
                                        }}
                                        className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:opacity-30"
                                      >
                                        <ArrowDown className="size-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        title="删除此子技能"
                                        onClick={() =>
                                          setEditDraft({
                                            ...editDraft,
                                            subskills: editDraft.subskills.filter(
                                              (_, i) => i !== idx,
                                            ),
                                          })
                                        }
                                        className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                                      >
                                        <Trash2 className="size-3.5" />
                                      </button>
                                    </>
                                  ) : (
                                    <span
                                      className={cn(
                                        'rounded-md border px-2 py-0.5 text-[11px] font-medium',
                                        difficultyBadge(skill.difficulty),
                                      )}
                                    >
                                      {skill.difficulty}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="space-y-2.5 text-[13px] leading-relaxed">
                                {editing && editDraft ? (
                                  <>
                                    <div>
                                      <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                                        核心知识要点
                                      </label>
                                      <textarea
                                        rows={2}
                                        value={skill.coreConcept}
                                        onChange={(e) => {
                                          const next = [...editDraft.subskills];
                                          next[idx] = { ...skill, coreConcept: e.target.value };
                                          setEditDraft({ ...editDraft, subskills: next });
                                        }}
                                        className="w-full rounded border border-border bg-background p-2 text-[12.5px] outline-none focus:border-[#0e7490]"
                                        placeholder="核心知识要点"
                                      />
                                    </div>
                                    <div>
                                      <label className="mb-1 block text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                        学生常见迷思 / 易错点
                                      </label>
                                      <textarea
                                        rows={2}
                                        value={skill.commonMisconception}
                                        onChange={(e) => {
                                          const next = [...editDraft.subskills];
                                          next[idx] = {
                                            ...skill,
                                            commonMisconception: e.target.value,
                                          };
                                          setEditDraft({ ...editDraft, subskills: next });
                                        }}
                                        className="w-full rounded border border-border bg-background p-2 text-[12.5px] outline-none focus:border-[#0e7490]"
                                        placeholder="学生常见迷思"
                                      />
                                    </div>
                                    <div>
                                      <label className="mb-1 block text-[11px] font-medium text-[#0e7490] dark:text-cyan-400">
                                        课堂枢纽追问
                                      </label>
                                      <textarea
                                        rows={2}
                                        value={skill.hingeQuestion}
                                        onChange={(e) => {
                                          const next = [...editDraft.subskills];
                                          next[idx] = { ...skill, hingeQuestion: e.target.value };
                                          setEditDraft({ ...editDraft, subskills: next });
                                        }}
                                        className="w-full rounded border border-border bg-background p-2 text-[12.5px] outline-none focus:border-[#0e7490]"
                                        placeholder="课堂枢纽追问"
                                      />
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <p className="text-foreground/85">
                                      <MathText text={skill.coreConcept} />
                                    </p>
                                    <div className="rounded-lg bg-amber-500/[0.06] px-3 py-2 text-[12.5px] text-foreground/85">
                                      <span className="mr-1.5 inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                                        <AlertCircle className="size-3.5" />
                                        常见迷思：
                                      </span>
                                      <MathText text={skill.commonMisconception} />
                                    </div>
                                    <div className="rounded-lg bg-[#0e7490]/[0.05] px-3 py-2 text-[12.5px] text-foreground/85">
                                      <span className="mr-1.5 inline-flex items-center gap-1 font-medium text-[#0e7490] dark:text-sky-400">
                                        <HelpCircle className="size-3.5" />
                                        枢纽追问：
                                      </span>
                                      <MathText text={skill.hingeQuestion} />
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          ),
                        )}
                      </div>
                    </section>

                    {/* Section 3: Classroom Stages (Full Add / Delete / Reorder / Edit) */}
                    <section className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                          课堂推进节拍
                        </h2>
                        {!editing && activePlan ? (
                          <SectionAiRewriteTrigger
                            planId={activePlan.id}
                            section="lessonStages"
                            onPreviewReady={setPendingRewrite}
                          />
                        ) : null}
                        {editing && editDraft && (
                          <button
                            type="button"
                            data-testid="qisi-add-stage-btn"
                            onClick={() =>
                              setEditDraft({
                                ...editDraft,
                                lessonStages: [
                                  ...editDraft.lessonStages,
                                  {
                                    stage: `新教学阶段 ${editDraft.lessonStages.length + 1}`,
                                    duration: '10 分钟',
                                    teacherAction: '',
                                    studentActivity: '',
                                    keyQuestion: '',
                                  },
                                ],
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[#0e7490]/35 bg-[#0e7490]/[0.06] px-2.5 py-1 text-[12px] font-medium text-[#0e7490] transition-colors hover:bg-[#0e7490]/12 dark:text-cyan-300"
                          >
                            <Plus className="size-3.5" /> 添加教学阶段
                          </button>
                        )}
                      </div>
                      <div className="divide-y divide-border/60 rounded-xl border border-border/70 bg-card">
                        {(editing && editDraft
                          ? editDraft.lessonStages
                          : activePlan.lessonStages
                        ).map((stage, idx) => (
                          <div key={idx} className="grid grid-cols-1 gap-3 p-5 md:grid-cols-[200px_1fr]">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[11px] font-mono uppercase text-muted-foreground">
                                  Stage {String(idx + 1).padStart(2, '0')}
                                  {!(editing && editDraft) && ` · ${stage.duration}`}
                                </span>
                                {editing && editDraft && (
                                  <div className="flex items-center gap-0.5">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      title="上移阶段"
                                      onClick={() => {
                                        const next = [...editDraft.lessonStages];
                                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                        setEditDraft({ ...editDraft, lessonStages: next });
                                      }}
                                      className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:opacity-30"
                                    >
                                      <ArrowUp className="size-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === editDraft.lessonStages.length - 1}
                                      title="下移阶段"
                                      onClick={() => {
                                        const next = [...editDraft.lessonStages];
                                        [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                        setEditDraft({ ...editDraft, lessonStages: next });
                                      }}
                                      className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:opacity-30"
                                    >
                                      <ArrowDown className="size-3" />
                                    </button>
                                    <button
                                      type="button"
                                      title="删除阶段"
                                      onClick={() =>
                                        setEditDraft({
                                          ...editDraft,
                                          lessonStages: editDraft.lessonStages.filter(
                                            (_, i) => i !== idx,
                                          ),
                                        })
                                      }
                                      className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                                    >
                                      <Trash2 className="size-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                              {editing && editDraft ? (
                                <div className="space-y-1.5">
                                  <input
                                    type="text"
                                    value={stage.stage}
                                    placeholder="阶段名称"
                                    onChange={(e) => {
                                      const next = [...editDraft.lessonStages];
                                      next[idx] = { ...stage, stage: e.target.value };
                                      setEditDraft({ ...editDraft, lessonStages: next });
                                    }}
                                    className="w-full rounded border border-border bg-background px-2 py-1 text-[13.5px] font-semibold outline-none focus:border-[#0e7490]"
                                  />
                                  <input
                                    type="text"
                                    value={stage.duration}
                                    placeholder="时长（如 10 分钟）"
                                    onChange={(e) => {
                                      const next = [...editDraft.lessonStages];
                                      next[idx] = { ...stage, duration: e.target.value };
                                      setEditDraft({ ...editDraft, lessonStages: next });
                                    }}
                                    className="w-full rounded border border-border bg-background px-2 py-1 text-[12px] outline-none focus:border-[#0e7490]"
                                  />
                                </div>
                              ) : (
                                <div className="text-[14.5px] font-semibold text-foreground">
                                  {stage.stage}
                                </div>
                              )}
                            </div>
                            <div className="space-y-2 text-[13.5px] leading-relaxed text-foreground/85">
                              {editing && editDraft ? (
                                <>
                                  <div>
                                    <label className="mb-0.5 block text-[11px] font-medium text-muted-foreground">
                                      教师引导动作
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={stage.teacherAction}
                                      placeholder="教师精准引导动作"
                                      onChange={(e) => {
                                        const next = [...editDraft.lessonStages];
                                        next[idx] = { ...stage, teacherAction: e.target.value };
                                        setEditDraft({ ...editDraft, lessonStages: next });
                                      }}
                                      className="w-full rounded border border-border bg-background p-2 text-[12.5px] outline-none focus:border-[#0e7490]"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-0.5 block text-[11px] font-medium text-muted-foreground">
                                      学生课堂活动
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={stage.studentActivity}
                                      placeholder="学生思考/探究活动"
                                      onChange={(e) => {
                                        const next = [...editDraft.lessonStages];
                                        next[idx] = { ...stage, studentActivity: e.target.value };
                                        setEditDraft({ ...editDraft, lessonStages: next });
                                      }}
                                      className="w-full rounded border border-border bg-background p-2 text-[12.5px] outline-none focus:border-[#0e7490]"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-0.5 block text-[11px] font-medium text-[#0e7490] dark:text-cyan-400">
                                      核心启发设问
                                    </label>
                                    <input
                                      type="text"
                                      value={stage.keyQuestion}
                                      placeholder="该阶段最关键的启发设问"
                                      onChange={(e) => {
                                        const next = [...editDraft.lessonStages];
                                        next[idx] = { ...stage, keyQuestion: e.target.value };
                                        setEditDraft({ ...editDraft, lessonStages: next });
                                      }}
                                      className="w-full rounded border border-border bg-background px-2 py-1.5 text-[12.5px] outline-none focus:border-[#0e7490]"
                                    />
                                  </div>
                                </>
                              ) : (
                                <>
                                  <p>
                                    <span className="font-medium text-foreground">教师引导：</span>
                                    <MathText text={stage.teacherAction} />
                                  </p>
                                  <p>
                                    <span className="font-medium text-foreground">学生活动：</span>
                                    <MathText text={stage.studentActivity} />
                                  </p>
                                  <p className="text-[13px] text-[#0e7490] dark:text-sky-400">
                                    <span className="font-medium">关键设问：</span>
                                    <MathText text={stage.keyQuestion} />
                                  </p>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* Section 4: Custom Modular Teaching Blocks & Interactive Widgets */}
                    <LessonCustomBlocksSection
                      blocks={
                        editing && editDraft
                          ? (editDraft.customBlocks ?? [])
                          : (activePlan.customBlocks ?? [])
                      }
                      editing={Boolean(editing && editDraft)}
                      onChange={(nextBlocks) => {
                        if (editDraft) {
                          setEditDraft({ ...editDraft, customBlocks: nextBlocks });
                        }
                      }}
                      onQuickToggleChecklist={(blockId, itemId) =>
                        void handleQuickToggleChecklist(blockId, itemId)
                      }
                    />
                  </>
                ) : (
                  <>
                    {/* Tomlinson 3-Tier Differentiation */}
                    <section className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Layers className="size-4 text-muted-foreground" />
                          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Tomlinson 三层差异化分层脚手架
                          </h2>
                        </div>
                        {!editing && activePlan ? (
                          <SectionAiRewriteTrigger
                            planId={activePlan.id}
                            section="differentiation"
                            onPreviewReady={setPendingRewrite}
                          />
                        ) : null}
                      </div>
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                        {(
                          [
                            { key: 'foundation', label: '基础巩固层', accent: 'text-emerald-700 dark:text-emerald-400' },
                            { key: 'standard', label: '标准进阶层', accent: 'text-sky-700 dark:text-sky-400' },
                            { key: 'advanced', label: '拓展挑战层', accent: 'text-indigo-700 dark:text-indigo-400' },
                          ] as const
                        ).map(({ key, label, accent }) => {
                          const tier =
                            editing && editDraft
                              ? editDraft.differentiation[key]
                              : activePlan.differentiation[key];
                          return (
                            <div
                              key={key}
                              className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-5"
                            >
                              <h3 className={cn('text-[14px] font-semibold', accent)}>{label}</h3>
                              {editing && editDraft ? (
                                <div className="space-y-2 text-[12.5px]">
                                  <textarea
                                    rows={2}
                                    value={tier.target}
                                    onChange={(e) =>
                                      setEditDraft({
                                        ...editDraft,
                                        differentiation: {
                                          ...editDraft.differentiation,
                                          [key]: { ...tier, target: e.target.value },
                                        },
                                      })
                                    }
                                    className="w-full rounded border border-border bg-background p-2 outline-none focus:border-[#0e7490]"
                                    placeholder="适用对象"
                                  />
                                  <textarea
                                    rows={3}
                                    value={tier.scaffold}
                                    onChange={(e) =>
                                      setEditDraft({
                                        ...editDraft,
                                        differentiation: {
                                          ...editDraft.differentiation,
                                          [key]: { ...tier, scaffold: e.target.value },
                                        },
                                      })
                                    }
                                    className="w-full rounded border border-border bg-background p-2 outline-none focus:border-[#0e7490]"
                                    placeholder="支架支持"
                                  />
                                  <textarea
                                    rows={3}
                                    value={tier.task}
                                    onChange={(e) =>
                                      setEditDraft({
                                        ...editDraft,
                                        differentiation: {
                                          ...editDraft.differentiation,
                                          [key]: { ...tier, task: e.target.value },
                                        },
                                      })
                                    }
                                    className="w-full rounded border border-border bg-background p-2 outline-none focus:border-[#0e7490]"
                                    placeholder="核心任务"
                                  />
                                </div>
                              ) : (
                                <div className="space-y-3 text-[13px] leading-relaxed text-foreground/85">
                                  <div>
                                    <div className="mb-0.5 text-[11.5px] font-medium text-muted-foreground">
                                      适用画像
                                    </div>
                                    <MathText text={tier.target} />
                                  </div>
                                  <div>
                                    <div className="mb-0.5 text-[11.5px] font-medium text-muted-foreground">
                                      支架工具
                                    </div>
                                    <MathText text={tier.scaffold} />
                                  </div>
                                  <div>
                                    <div className="mb-0.5 text-[11.5px] font-medium text-muted-foreground">
                                      核心任务
                                    </div>
                                    <MathText text={tier.task} />
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    {/* Socratic Guidelines */}
                    <section className="space-y-3">
                      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                        课堂启发式设问与引导策略（自动融入逐字授课稿）
                      </h2>
                      {editing && editDraft ? (
                        <textarea
                          rows={5}
                          value={editDraft.socraticGuidelines}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, socraticGuidelines: e.target.value })
                          }
                          className="w-full rounded-xl border border-border bg-background p-4 text-[13.5px] leading-relaxed outline-none focus:border-[#0e7490]"
                        />
                      ) : (
                        <div className="whitespace-pre-line rounded-xl border border-border/70 bg-muted/30 p-5 text-[13.5px] leading-relaxed text-foreground/90">
                          <MathText text={activePlan.socraticGuidelines} />
                        </div>
                      )}
                    </section>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      {/* Create New Lesson Prep Dialog */}
      <Dialog open={createOpen} onOpenChange={(open) => !generating && setCreateOpen(open)}>
        <DialogContent className="sm:max-w-[580px]">
          <div className="space-y-4">
            <div>
              <DialogTitle className="text-[17px] font-semibold tracking-tight">
                新建 AI 智能备课
              </DialogTitle>
              <DialogDescription className="mt-1 text-[13px] text-muted-foreground">
                输入本节课主题或上传参考讲义，系统将自动拆解子技能图谱、常见迷思、枢纽追问与三层差异化脚手架。
              </DialogDescription>
            </div>

            {/* Quick Discipline Presets */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  disabled={generating}
                  className="rounded-full border border-border/80 bg-muted/40 px-2.5 py-1 text-[11.5px] text-foreground/80 transition-colors hover:border-[#0e7490]/40 hover:bg-[#0e7490]/5 hover:text-[#0e7490]"
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void handleGenerate(e)} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-[12.5px] font-medium text-foreground">
                  核心课题 / 知识点 <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  disabled={generating}
                  placeholder="例如：二次函数最值与闭区间含参讨论 / 光合作用暗反应机制"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[13.5px] outline-none focus:border-[#0e7490]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-medium text-foreground">学科</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    disabled={generating}
                    placeholder="如：高中物理"
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[13px] outline-none focus:border-[#0e7490]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-medium text-foreground">学段 / 年级</label>
                  <input
                    type="text"
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(e.target.value)}
                    disabled={generating}
                    placeholder="如：高一"
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[13px] outline-none focus:border-[#0e7490]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-medium text-foreground">计划课时（分钟）</label>
                  <input
                    type="number"
                    min={15}
                    max={180}
                    value={durationMins}
                    onChange={(e) => setDurationMins(Number(e.target.value) || 45)}
                    disabled={generating}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[13px] outline-none focus:border-[#0e7490]"
                  />
                </div>
              </div>

              <TextbookInlinePicker
                subject={subject}
                gradeLevel={gradeLevel}
                value={createTextbook}
                onChange={setCreateTextbook}
                onPickChapter={(ch, gradeHint) => {
                  if (!topic.trim()) setTopic(ch);
                  if (gradeHint) setGradeLevel(gradeHint);
                }}
                compact
                testIdPrefix="qisi-create-textbook"
              />

              {/* 4-Tier Class Difficulty Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/25 px-3 py-2">
                <span className="text-[12px] font-medium text-foreground">
                  班型与教学难度梯度
                </span>
                <ClassDifficultyChip
                  value={createDifficulty}
                  onChange={setCreateDifficulty}
                  disabled={generating}
                  compact
                  testId="qisi-create-difficulty-chip"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12.5px] font-medium text-foreground">
                  学情痛点与教学侧重（选填，也可在此直接 Ctrl+V 粘贴课本/难题截图）
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onPaste={(e) => {
                    const imgItem = Array.from(e.clipboardData.items).find((it) =>
                      it.type.startsWith('image/'),
                    );
                    if (!imgItem) return;
                    const blob = imgItem.getAsFile();
                    if (!blob) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') {
                        setPastedImageDataUrl(reader.result);
                        toast.success('已捕获剪贴板截图，生成时将自动多模态识别题干与公式');
                      }
                    };
                    reader.readAsDataURL(blob);
                  }}
                  disabled={generating}
                  placeholder="例如：奥赛班想加讲一道压轴题（可直接 Ctrl+V 贴图），或基础班希望多做生活类比"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px] outline-none focus:border-[#0e7490]"
                />
              </div>

              {/* Upgraded Multimodal Reference & Must-Teach Question Upload */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[12.5px] font-medium text-foreground">
                    上传课本拍照 / 原题截图 / 旧 Word (.docx) / PDF（选填）
                  </label>
                  <div className="inline-flex items-center gap-1 rounded-lg bg-muted p-0.5 text-[11px]">
                    {(
                      [
                        ['textbook_page', '📖 课本原页'],
                        ['must_teach_question', '📌 原题必讲'],
                        ['reference', '📚 参考背景'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setMaterialIntent(id)}
                        className={cn(
                          'rounded-md px-2 py-0.5 font-medium transition-colors',
                          materialIntent === id
                            ? 'bg-background text-foreground shadow-2xs'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".docx,.pdf,.md,.txt,.jpg,.jpeg,.png,.webp,image/*,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
                  className="hidden"
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                />
                {pastedImageDataUrl ? (
                  <div className="flex items-center justify-between rounded-lg border border-emerald-500/35 bg-emerald-500/[0.06] px-3 py-2 text-[12px]">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={pastedImageDataUrl}
                        alt="已粘贴截图"
                        className="size-10 rounded border border-border object-cover"
                      />
                      <span className="font-medium text-emerald-800 dark:text-emerald-200">
                        已粘贴截图（生成时自动识图提取文字与公式）
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPastedImageDataUrl('')}
                      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : null}
                {uploadFile ? (
                  <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-[12.5px]">
                    <span className="flex items-center gap-2 truncate">
                      <FileText className="size-4 shrink-0 text-[#0e7490]" />
                      <span className="truncate">{uploadFile.name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border/90 bg-muted/20 px-3 py-2.5 text-[12.5px] text-muted-foreground transition-colors hover:border-[#0e7490]/50 hover:text-foreground"
                  >
                    <Upload className="size-3.5" />
                    选择课本照片 / 题目截图 / 旧 Word (.docx) / PDF（≤ 10MB，支持上方直接 Ctrl+V 贴图）
                  </button>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  disabled={generating}
                  className="h-9 rounded-lg border border-border/80 px-3.5 text-[13px] font-medium text-foreground/80 hover:bg-muted"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={generating || !topic.trim()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0e7490] px-4 text-[13px] font-medium text-white shadow-xs transition-colors hover:bg-[#0b5e75] disabled:opacity-60"
                >
                  {generating ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      正在智能生成教案…
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-3.5" />
                      AI 生成结构化教案
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cross-Edition Adaptation Dialog (同课异构 · 一键换版本重构) */}
      <Dialog open={adaptOpen} onOpenChange={(v) => !adapting && setAdaptOpen(v)}>
        <DialogContent
          className="max-h-[90vh] overflow-y-auto sm:max-w-[580px]"
          data-testid="qisi-adapt-textbook-dialog"
        >
          <form onSubmit={(e) => void handleAdaptTextbook(e)} className="space-y-4">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#0e7490]/10 text-[#0e7490]">
                <RefreshCw className="size-4" />
              </span>
              <div>
                <DialogTitle className="text-[16.5px] font-semibold tracking-tight">
                  同课异构 · 切换教材版本重构教案
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-[12.5px] text-muted-foreground">
                  基于《{activePlan?.title}》（当前：{activePlan ? formatTextbookFullLabel(activePlan) : ''}），按目标教材的经典实验、前置知识边界与术语习惯派生全新适配版本，原教案保留不动。
                </DialogDescription>
              </div>
            </div>

            <TextbookInlinePicker
              subject={activePlan?.subject ?? ''}
              gradeLevel={activePlan?.gradeLevel ?? ''}
              value={adaptTextbook}
              onChange={setAdaptTextbook}
              testIdPrefix="qisi-adapt-textbook"
            />

            <div className="space-y-1.5">
              <label className="text-[12.5px] font-medium text-foreground">
                额外重构说明（选填）
              </label>
              <textarea
                rows={2}
                value={adaptNotes}
                onChange={(e) => setAdaptNotes(e.target.value)}
                disabled={adapting}
                placeholder="例如：保留原分层作业结构，导入实验换成目标教材的迷你实验室器材"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px] outline-none focus:border-[#0e7490]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-3">
              <button
                type="button"
                onClick={() => setAdaptOpen(false)}
                disabled={adapting}
                className="h-9 rounded-lg border border-border/80 px-3.5 text-[13px] font-medium text-foreground/80 hover:bg-muted"
              >
                取消
              </button>
              <button
                type="submit"
                data-testid="qisi-adapt-textbook-submit-btn"
                disabled={adapting || !adaptTextbook.textbookVersion.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0e7490] px-4 text-[13px] font-medium text-white shadow-xs transition-colors hover:bg-[#0b5e75] disabled:opacity-60"
              >
                {adapting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    正在按目标教材重构…
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5" />
                    生成适配版新教案
                  </>
                )}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
