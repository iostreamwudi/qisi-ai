'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpenCheck,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  FileText,
  Lightbulb,
  Plus,
  Presentation,
  Sparkles,
  Square,
  Table2,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  CalloutTone,
  LessonChecklistItem,
  LessonCustomBlock,
  LessonCustomBlockType,
} from '@/lib/qisi/lesson-prep-types';
import { MathText } from './MathText';

interface WidgetMeta {
  readonly type: LessonCustomBlockType;
  readonly label: string;
  readonly desc: string;
  readonly icon: typeof Presentation;
  readonly create: () => LessonCustomBlock;
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const LESSON_WIDGET_CATALOG: readonly WidgetMeta[] = [
  {
    type: 'blackboard',
    label: '板书设计框',
    desc: '主板书结构 + 副板书演算区',
    icon: Presentation,
    create: () => ({
      id: uid('blk'),
      type: 'blackboard',
      title: '课堂板书设计',
      content: '一、核心概念与主干脉络\n二、关键公式 / 方法口诀\n三、易错警示红笔标注',
      sideContent: '例题演算与学生典型错解对比区',
    }),
  },
  {
    type: 'exercise',
    label: '随堂例题卡',
    desc: '题干、易错点拨与可折叠答案',
    icon: BookOpenCheck,
    create: () => ({
      id: uid('blk'),
      type: 'exercise',
      title: '随堂典例与变式训练',
      difficulty: '提升',
      question: '在此输入例题题干（支持 $LaTeX$ 数学公式）…',
      hint: '提示学生先找已知条件与隐含限制，警惕常见误区。',
      answer: '写出分步解题思路与最终结论…',
    }),
  },
  {
    type: 'checklist',
    label: '教具准备清单',
    desc: '可勾选的课前教具/实验器材列表',
    icon: CheckSquare,
    create: () => ({
      id: uid('blk'),
      type: 'checklist',
      title: '教具与课前准备清单',
      items: [
        { id: uid('chk'), text: '教学演示课件与随堂学习单（按人数印制）', checked: false },
        { id: uid('chk'), text: '实物教具 / 实验演示器材检查就位', checked: false },
      ],
    }),
  },
  {
    type: 'table',
    label: '对比/量规表格',
    desc: '自由增删行列的概念对比或评价表',
    icon: Table2,
    create: () => ({
      id: uid('blk'),
      type: 'table',
      title: '核心概念对比 / 课堂评价量规',
      columns: ['对比维度', '概念 A / 达标表现', '概念 B / 优秀表现'],
      rows: [
        ['核心特征', '能准确复述基本定义', '能结合生活情境举一反三'],
        ['易错辨析', '在提示下能发现错误', '能独立指出错误原因并修正'],
      ],
    }),
  },
  {
    type: 'callout',
    label: '重难点提示框',
    desc: '重点、难点、易错警示或教后反思',
    icon: Lightbulb,
    create: () => ({
      id: uid('blk'),
      type: 'callout',
      title: '教学重难点与防踩坑提示',
      tone: 'warning',
      content: '在此记录本节课必须反复强化的关键突破点或安全/纪律提醒…',
    }),
  },
  {
    type: 'homework',
    label: '分层课后作业',
    desc: '必做巩固 / 选做提升 / 实践拓展',
    icon: ClipboardList,
    create: () => ({
      id: uid('blk'),
      type: 'homework',
      title: '分层课后作业布置',
      requiredTask: '【必做】教材课后基础题第 1–3 题（巩固核心方法，约 10 分钟）',
      optionalTask: '【选做】变式综合提升题 2 道（适合学有余力同学挑战）',
      extensionTask: '【实践】寻找生活中 1 个应用本节知识的真实案例并记录下来',
    }),
  },
  {
    type: 'richtext',
    label: '自由文本模块',
    desc: '教后反思、跨学科素材或任意板块',
    icon: FileText,
    create: () => ({
      id: uid('blk'),
      type: 'richtext',
      title: '教学反思与补充说明',
      content: '记录本节课的课堂生成亮点、时间把控复盘及下轮改进思路…',
    }),
  },
];

const TONE_STYLES: Record<
  CalloutTone,
  { label: string; border: string; bg: string; badge: string }
> = {
  keypoint: {
    label: '教学重点',
    border: 'border-l-[#0e7490]',
    bg: 'bg-cyan-50/55 dark:bg-cyan-950/25',
    badge: 'bg-[#0e7490]/10 text-[#0e7490] dark:text-cyan-300',
  },
  difficulty: {
    label: '教学难点',
    border: 'border-l-amber-500',
    bg: 'bg-amber-50/55 dark:bg-amber-950/20',
    badge: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  },
  warning: {
    label: '易错警示',
    border: 'border-l-rose-500',
    bg: 'bg-rose-50/55 dark:bg-rose-950/20',
    badge: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  },
  reflection: {
    label: '教后反思',
    border: 'border-l-emerald-600',
    bg: 'bg-emerald-50/50 dark:bg-emerald-950/20',
    badge: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
};

export interface LessonCustomBlocksSectionProps {
  readonly blocks: readonly LessonCustomBlock[];
  readonly editing: boolean;
  readonly onChange: (next: readonly LessonCustomBlock[]) => void;
  /** Allows toggling checklist checkboxes even in read mode */
  readonly onQuickToggleChecklist?: (blockId: string, itemId: string) => void;
}

export function LessonCustomBlocksSection({
  blocks,
  editing,
  onChange,
  onQuickToggleChecklist,
}: LessonCustomBlocksSectionProps) {
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>({});

  const addBlock = (meta: WidgetMeta) => {
    onChange([...blocks, meta.create()]);
  };

  const updateBlock = (index: number, patch: Partial<LessonCustomBlock>) => {
    const next = [...blocks];
    next[index] = { ...next[index], ...patch };
    onChange(next);
  };

  const removeBlock = (index: number) => {
    onChange(blocks.filter((_, i) => i !== index));
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange(next);
  };

  const duplicateBlock = (index: number) => {
    const source = blocks[index];
    const clone: LessonCustomBlock = {
      ...source,
      id: uid('blk'),
      title: `${source.title}（副本）`,
      items: source.items?.map((it) => ({ ...it, id: uid('chk') })),
      columns: source.columns ? [...source.columns] : undefined,
      rows: source.rows?.map((r) => [...r]),
    };
    const next = [...blocks];
    next.splice(index + 1, 0, clone);
    onChange(next);
  };

  if (!editing && blocks.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4" data-testid="qisi-custom-blocks-section">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
            扩展教案模块与自定义教学控件
          </h2>
          {blocks.length > 0 && (
            <span className="rounded-full bg-[#0e7490]/10 px-2 py-0.5 text-[11px] font-medium text-[#0e7490] dark:text-cyan-300">
              {blocks.length} 个组件
            </span>
          )}
        </div>
        {editing && (
          <span className="text-[11.5px] text-muted-foreground">
            点击下方控件即刻插入，支持增删、编辑与上下调序
          </span>
        )}
      </div>

      {/* Widget Picker Palette (Edit Mode) */}
      {editing && (
        <div
          data-testid="qisi-widget-palette"
          className="rounded-xl border border-dashed border-[#0e7490]/35 bg-[#f7f5ef]/85 p-3.5 dark:bg-white/[0.03]"
        >
          <div className="mb-2.5 flex items-center gap-1.5 text-[12px] font-semibold text-[#0e7490] dark:text-cyan-300">
            <Sparkles className="size-3.5" />
            <span>添加教案组件（点击插入到教案中）</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {LESSON_WIDGET_CATALOG.map((meta) => {
              const Icon = meta.icon;
              return (
                <button
                  key={meta.type}
                  type="button"
                  data-testid={`qisi-add-widget-${meta.type}`}
                  onClick={() => addBlock(meta)}
                  className="group flex items-start gap-2 rounded-lg border border-border/80 bg-background px-2.5 py-2 text-left transition-all hover:border-[#0e7490]/60 hover:bg-[#0e7490]/[0.04]"
                >
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-[#0e7490]/10 text-[#0e7490] transition-colors group-hover:bg-[#0e7490] group-hover:text-white dark:text-cyan-300">
                    <Icon className="size-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12px] font-semibold text-foreground">
                      + {meta.label}
                    </span>
                    <span className="block truncate text-[10.5px] text-muted-foreground">
                      {meta.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Rendered Custom Blocks */}
      {blocks.length === 0 && editing ? (
        <div className="rounded-xl border border-border/70 bg-card/60 px-5 py-6 text-center text-[12.5px] text-muted-foreground">
          暂未添加自定义教案组件。可点击上方任意控件（如板书设计框、随堂例题卡、对比表格、教具清单等）丰富本节教案。
        </div>
      ) : (
        <div className="space-y-4">
          {blocks.map((block, index) => {
            const meta =
              LESSON_WIDGET_CATALOG.find((m) => m.type === block.type) ??
              LESSON_WIDGET_CATALOG[LESSON_WIDGET_CATALOG.length - 1];
            const Icon = meta.icon;

            return (
              <div
                key={block.id}
                data-testid={`qisi-custom-block-${block.type}`}
                className="rounded-xl border border-border/80 bg-card shadow-2xs transition-colors"
              >
                {/* Block Header */}
                <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-[#faf8f3] px-4 py-2.5 rounded-t-xl dark:bg-white/[0.03]">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-[#0e7490]/10 text-[#0e7490] dark:text-cyan-300">
                      <Icon className="size-3.5" />
                    </span>
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                      {meta.label}
                    </span>
                    {editing ? (
                      <input
                        value={block.title}
                        onChange={(e) => updateBlock(index, { title: e.target.value })}
                        placeholder="输入模块标题"
                        className="min-w-0 flex-1 rounded-md border border-border/80 bg-background px-2.5 py-1 text-[13.5px] font-semibold text-foreground outline-none focus:border-[#0e7490]"
                      />
                    ) : (
                      <h3 className="truncate text-[14px] font-semibold text-foreground">
                        {block.title}
                      </h3>
                    )}
                  </div>

                  {editing && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveBlock(index, -1)}
                        disabled={index === 0}
                        title="上移模块"
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBlock(index, 1)}
                        disabled={index === blocks.length - 1}
                        title="下移模块"
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateBlock(index)}
                        title="复制一份"
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Copy className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBlock(index)}
                        title="删除模块"
                        data-testid={`qisi-delete-block-${index}`}
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Block Body by Widget Type */}
                <div className="p-4">
                  {/* 1. BLACKBOARD */}
                  {block.type === 'blackboard' && (
                    editing ? (
                      <div className="grid gap-3 md:grid-cols-[1.6fr_1fr]">
                        <div>
                          <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
                            主板书区（核心框架 / 公式 / 口诀）
                          </label>
                          <textarea
                            rows={5}
                            value={block.content ?? ''}
                            onChange={(e) => updateBlock(index, { content: e.target.value })}
                            className="w-full rounded-lg border border-border bg-background p-2.5 text-[13px] leading-relaxed outline-none focus:border-[#0e7490]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
                            副板书区（例题演算 / 错题对比）
                          </label>
                          <textarea
                            rows={5}
                            value={block.sideContent ?? ''}
                            onChange={(e) => updateBlock(index, { sideContent: e.target.value })}
                            className="w-full rounded-lg border border-border bg-background p-2.5 text-[13px] leading-relaxed outline-none focus:border-[#0e7490]"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="grid gap-3 rounded-xl border-2 border-amber-900/25 bg-[#1b3a34] p-4 text-[#f3f6f1] shadow-inner md:grid-cols-[1.6fr_1fr]">
                        <div className="space-y-1.5 border-b border-white/15 pb-3 md:border-b-0 md:border-r md:pb-0 md:pr-4">
                          <div className="text-[11px] font-semibold tracking-wider text-amber-200/90">
                            主板书区
                          </div>
                          <div className="whitespace-pre-line text-[13.5px] leading-relaxed">
                            <MathText text={block.content ?? ''} />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold tracking-wider text-emerald-200/80">
                            副板书 / 演算区
                          </div>
                          <div className="whitespace-pre-line text-[13px] leading-relaxed text-white/85">
                            <MathText text={block.sideContent ?? '（留白机动演算）'} />
                          </div>
                        </div>
                      </div>
                    )
                  )}

                  {/* 2. EXERCISE */}
                  {block.type === 'exercise' && (
                    editing ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] font-medium text-muted-foreground">
                            题目难度：
                          </span>
                          {(['基础', '提升', '挑战'] as const).map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => updateBlock(index, { difficulty: lvl })}
                              className={cn(
                                'rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition-colors',
                                (block.difficulty ?? '提升') === lvl
                                  ? 'bg-[#0e7490] text-white'
                                  : 'bg-muted text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>
                        <div>
                          <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
                            题干内容（支持 $LaTeX$）
                          </label>
                          <textarea
                            rows={3}
                            value={block.question ?? ''}
                            onChange={(e) => updateBlock(index, { question: e.target.value })}
                            className="w-full rounded-lg border border-border bg-background p-2.5 text-[13px] leading-relaxed outline-none focus:border-[#0e7490]"
                          />
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
                              易错点 / 启发点拨
                            </label>
                            <textarea
                              rows={2}
                              value={block.hint ?? ''}
                              onChange={(e) => updateBlock(index, { hint: e.target.value })}
                              className="w-full rounded-lg border border-border bg-background p-2.5 text-[13px] outline-none focus:border-[#0e7490]"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11.5px] font-medium text-muted-foreground">
                              参考解析与答案
                            </label>
                            <textarea
                              rows={2}
                              value={block.answer ?? ''}
                              onChange={(e) => updateBlock(index, { answer: e.target.value })}
                              className="w-full rounded-lg border border-border bg-background p-2.5 text-[13px] outline-none focus:border-[#0e7490]"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 text-[13.5px]">
                        <div className="flex items-start justify-between gap-3">
                          <div className="whitespace-pre-line leading-relaxed text-foreground">
                            <MathText text={block.question ?? ''} />
                          </div>
                          <span className="shrink-0 rounded-full bg-[#0e7490]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#0e7490] dark:text-cyan-300">
                            {block.difficulty ?? '提升'}
                          </span>
                        </div>
                        {block.hint && (
                          <div className="rounded-lg border-l-2 border-amber-500 bg-amber-50/60 px-3 py-2 text-[12.5px] text-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
                            <span className="font-semibold">易错点拨：</span>
                            <MathText text={block.hint} />
                          </div>
                        )}
                        {block.answer && (
                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedAnswers((prev) => ({
                                  ...prev,
                                  [block.id]: !prev[block.id],
                                }))
                              }
                              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0e7490] hover:underline dark:text-cyan-400"
                            >
                              {revealedAnswers[block.id] ? (
                                <>
                                  <ChevronUp className="size-3.5" /> 收起参考答案
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="size-3.5" /> 查看解析与答案
                                </>
                              )}
                            </button>
                            {revealedAnswers[block.id] && (
                              <div className="mt-2 whitespace-pre-line rounded-lg bg-muted/45 px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground/90">
                                <MathText text={block.answer} />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {/* 3. CHECKLIST */}
                  {block.type === 'checklist' && (
                    <div className="space-y-2">
                      {(block.items ?? []).map((item, itemIdx) => (
                        <div key={item.id} className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (editing) {
                                const nextItems: LessonChecklistItem[] = (block.items ?? []).map(
                                  (it, i) =>
                                    i === itemIdx ? { ...it, checked: !it.checked } : it,
                                );
                                updateBlock(index, { items: nextItems });
                              } else {
                                onQuickToggleChecklist?.(block.id, item.id);
                              }
                            }}
                            className="shrink-0 text-[#0e7490] hover:opacity-80 dark:text-cyan-400"
                          >
                            {item.checked ? (
                              <CheckSquare className="size-4" />
                            ) : (
                              <Square className="size-4 text-muted-foreground" />
                            )}
                          </button>
                          {editing ? (
                            <>
                              <input
                                value={item.text}
                                onChange={(e) => {
                                  const nextItems = (block.items ?? []).map((it, i) =>
                                    i === itemIdx ? { ...it, text: e.target.value } : it,
                                  );
                                  updateBlock(index, { items: nextItems });
                                }}
                                placeholder="输入准备事项…"
                                className="flex-1 rounded-md border border-border bg-background px-2.5 py-1 text-[13px] outline-none focus:border-[#0e7490]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(index, {
                                    items: (block.items ?? []).filter((_, i) => i !== itemIdx),
                                  })
                                }
                                title="删除条目"
                                className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </>
                          ) : (
                            <span
                              className={cn(
                                'text-[13.5px] leading-relaxed',
                                item.checked && 'text-muted-foreground line-through',
                              )}
                            >
                              <MathText text={item.text} />
                            </span>
                          )}
                        </div>
                      ))}
                      {editing && (
                        <button
                          type="button"
                          onClick={() =>
                            updateBlock(index, {
                              items: [
                                ...(block.items ?? []),
                                { id: uid('chk'), text: '', checked: false },
                              ],
                            })
                          }
                          className="mt-1 inline-flex items-center gap-1 rounded-md border border-dashed border-[#0e7490]/40 px-2.5 py-1 text-[12px] font-medium text-[#0e7490] hover:bg-[#0e7490]/5 dark:text-cyan-300"
                        >
                          <Plus className="size-3.5" /> 添加清单项
                        </button>
                      )}
                    </div>
                  )}

                  {/* 4. TABLE */}
                  {block.type === 'table' && (() => {
                    const cols = block.columns ?? ['列 1', '列 2'];
                    const rows = block.rows ?? [['', '']];
                    return (
                      <div className="space-y-2.5">
                        <div className="overflow-x-auto rounded-lg border border-border/80">
                          <table className="w-full border-collapse text-left text-[13px]">
                            <thead>
                              <tr className="bg-muted/50">
                                {cols.map((col, ci) => (
                                  <th
                                    key={ci}
                                    className="border-b border-r border-border/70 px-3 py-2 font-semibold last:border-r-0"
                                  >
                                    {editing ? (
                                      <div className="flex items-center gap-1">
                                        <input
                                          value={col}
                                          onChange={(e) => {
                                            const nextCols = [...cols];
                                            nextCols[ci] = e.target.value;
                                            updateBlock(index, { columns: nextCols });
                                          }}
                                          className="min-w-[80px] flex-1 rounded border border-border/70 bg-background px-2 py-0.5 text-[12.5px] font-semibold outline-none focus:border-[#0e7490]"
                                        />
                                        {cols.length > 1 && (
                                          <button
                                            type="button"
                                            title="删除此列"
                                            onClick={() => {
                                              const nextCols = cols.filter((_, i) => i !== ci);
                                              const nextRows = rows.map((r) =>
                                                r.filter((_, i) => i !== ci),
                                              );
                                              updateBlock(index, {
                                                columns: nextCols,
                                                rows: nextRows,
                                              });
                                            }}
                                            className="text-muted-foreground hover:text-rose-600"
                                          >
                                            <Trash2 className="size-3" />
                                          </button>
                                        )}
                                      </div>
                                    ) : (
                                      <MathText text={col} />
                                    )}
                                  </th>
                                ))}
                                {editing && (
                                  <th className="w-9 border-b border-border/70 px-1 text-center text-[11px] text-muted-foreground">
                                    操作
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody>
                              {rows.map((row, ri) => (
                                <tr
                                  key={ri}
                                  className="border-b border-border/60 last:border-b-0 odd:bg-background even:bg-muted/15"
                                >
                                  {cols.map((_, ci) => (
                                    <td
                                      key={ci}
                                      className="border-r border-border/60 px-3 py-2 align-top last:border-r-0"
                                    >
                                      {editing ? (
                                        <input
                                          value={row[ci] ?? ''}
                                          onChange={(e) => {
                                            const nextRows = rows.map((r, rIdx) => {
                                              if (rIdx !== ri) return r;
                                              const copy = cols.map((_, cIdx) => r[cIdx] ?? '');
                                              copy[ci] = e.target.value;
                                              return copy;
                                            });
                                            updateBlock(index, { rows: nextRows });
                                          }}
                                          className="w-full min-w-[80px] rounded border border-border/70 bg-background px-2 py-1 text-[12.5px] outline-none focus:border-[#0e7490]"
                                        />
                                      ) : (
                                        <MathText text={row[ci] ?? ''} />
                                      )}
                                    </td>
                                  ))}
                                  {editing && (
                                    <td className="px-1 text-center">
                                      <button
                                        type="button"
                                        title="删除此行"
                                        onClick={() =>
                                          updateBlock(index, {
                                            rows: rows.filter((_, i) => i !== ri),
                                          })
                                        }
                                        className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                                      >
                                        <Trash2 className="size-3" />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {editing && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(index, {
                                  rows: [...rows, cols.map(() => '')],
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-dashed border-[#0e7490]/40 px-2.5 py-1 text-[12px] font-medium text-[#0e7490] hover:bg-[#0e7490]/5 dark:text-cyan-300"
                            >
                              <Plus className="size-3.5" /> 添加一行
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(index, {
                                  columns: [...cols, `列 ${cols.length + 1}`],
                                  rows: rows.map((r) => [...r, '']),
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-dashed border-[#0e7490]/40 px-2.5 py-1 text-[12px] font-medium text-[#0e7490] hover:bg-[#0e7490]/5 dark:text-cyan-300"
                            >
                              <Plus className="size-3.5" /> 添加一列
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* 5. CALLOUT */}
                  {block.type === 'callout' && (() => {
                    const tone: CalloutTone = block.tone ?? 'keypoint';
                    const st = TONE_STYLES[tone];
                    return editing ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[12px] text-muted-foreground">提示类型：</span>
                          {(Object.keys(TONE_STYLES) as CalloutTone[]).map((tKey) => (
                            <button
                              key={tKey}
                              type="button"
                              onClick={() => updateBlock(index, { tone: tKey })}
                              className={cn(
                                'rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition-colors',
                                tone === tKey
                                  ? 'bg-[#0e7490] text-white'
                                  : 'bg-muted text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {TONE_STYLES[tKey].label}
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={3}
                          value={block.content ?? ''}
                          onChange={(e) => updateBlock(index, { content: e.target.value })}
                          className="w-full rounded-lg border border-border bg-background p-2.5 text-[13px] leading-relaxed outline-none focus:border-[#0e7490]"
                        />
                      </div>
                    ) : (
                      <div
                        className={cn(
                          'rounded-lg border-l-[3px] px-4 py-3 text-[13.5px] leading-relaxed',
                          st.border,
                          st.bg,
                        )}
                      >
                        <div className="mb-1 flex items-center gap-1.5">
                          {tone === 'warning' ? (
                            <AlertTriangle className="size-3.5 text-rose-600" />
                          ) : (
                            <Lightbulb className="size-3.5 text-[#0e7490]" />
                          )}
                          <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-semibold', st.badge)}>
                            {st.label}
                          </span>
                        </div>
                        <div className="whitespace-pre-line text-foreground/90">
                          <MathText text={block.content ?? ''} />
                        </div>
                      </div>
                    );
                  })()}

                  {/* 6. HOMEWORK */}
                  {block.type === 'homework' && (
                    editing ? (
                      <div className="grid gap-3 md:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300">
                            必做巩固题
                          </label>
                          <textarea
                            rows={3}
                            value={block.requiredTask ?? ''}
                            onChange={(e) => updateBlock(index, { requiredTask: e.target.value })}
                            className="w-full rounded-lg border border-border bg-background p-2 text-[12.5px] outline-none focus:border-[#0e7490]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11.5px] font-medium text-[#0e7490] dark:text-cyan-300">
                            选做提升题
                          </label>
                          <textarea
                            rows={3}
                            value={block.optionalTask ?? ''}
                            onChange={(e) => updateBlock(index, { optionalTask: e.target.value })}
                            className="w-full rounded-lg border border-border bg-background p-2 text-[12.5px] outline-none focus:border-[#0e7490]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11.5px] font-medium text-amber-700 dark:text-amber-300">
                            实践拓展任务
                          </label>
                          <textarea
                            rows={3}
                            value={block.extensionTask ?? ''}
                            onChange={(e) => updateBlock(index, { extensionTask: e.target.value })}
                            className="w-full rounded-lg border border-border bg-background p-2 text-[12.5px] outline-none focus:border-[#0e7490]"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="grid gap-3 md:grid-cols-3">
                        {[
                          { label: '必做巩固', value: block.requiredTask, tone: 'border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/15' },
                          { label: '选做提升', value: block.optionalTask, tone: 'border-[#0e7490]/30 bg-cyan-50/40 dark:bg-cyan-950/15' },
                          { label: '实践拓展', value: block.extensionTask, tone: 'border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/15' },
                        ]
                          .filter((x) => x.value?.trim())
                          .map((tier) => (
                            <div
                              key={tier.label}
                              className={cn('rounded-lg border p-3 text-[13px] leading-relaxed', tier.tone)}
                            >
                              <div className="mb-1 text-[11.5px] font-semibold text-foreground">
                                {tier.label}
                              </div>
                              <MathText text={tier.value ?? ''} />
                            </div>
                          ))}
                      </div>
                    )
                  )}

                  {/* 7. RICHTEXT */}
                  {block.type === 'richtext' && (
                    editing ? (
                      <textarea
                        rows={4}
                        value={block.content ?? ''}
                        onChange={(e) => updateBlock(index, { content: e.target.value })}
                        placeholder="输入自定义教案正文（支持 $LaTeX$ 公式）…"
                        className="w-full rounded-lg border border-border bg-background p-3 text-[13.5px] leading-relaxed outline-none focus:border-[#0e7490]"
                      />
                    ) : (
                      <div className="whitespace-pre-line text-[13.5px] leading-relaxed text-foreground/90">
                        <MathText text={block.content ?? ''} />
                      </div>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
