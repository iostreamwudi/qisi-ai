'use client';

/**
 * 16:9 Classroom Quiz Projection View — shared across:
 *  - WPS Presenter Console (main stage & next-slide preview)
 *  - Pure Audience Projector Window (`/present/[stageId]`)
 *  - Single-Screen Pure Fullscreen Mode
 *
 * Keeps answers & analysis hidden until the teacher steps `revealedCount` forward,
 * preventing spoilers on the classroom screen while rendering inline LaTeX crisply.
 */

import { useMemo } from 'react';
import katex from 'katex';
import { CheckCircle2, ClipboardCheck, HelpCircle } from 'lucide-react';
import { safeKatexOptions, type QuizQuestion } from '@openmaic/dsl';
import { repairCorruptedLatex } from '@openmaic/generation/browser';
import { cn } from '@/lib/utils';

function renderInlineMathHtml(raw: string): string {
  const repaired = repairCorruptedLatex(raw || '');
  const escaped = repaired
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const delimited = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g;
  return escaped.replace(delimited, (_m, a, b, c, d) => {
    const tex = String(a ?? b ?? c ?? d ?? '').trim();
    if (!tex) return '';
    try {
      return katex.renderToString(
        tex.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'),
        safeKatexOptions({ displayMode: false, throwOnError: false, output: 'html' }),
      );
    } catch {
      return tex;
    }
  });
}

function MathSpan({ text, className }: { readonly text: string; readonly className?: string }) {
  const html = useMemo(() => renderInlineMathHtml(text), [text]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function QuizSlideView({
  title,
  questions,
  revealedCount = 0,
  compact = false,
}: {
  readonly title: string;
  readonly questions: readonly QuizQuestion[];
  readonly revealedCount?: number;
  readonly compact?: boolean;
}) {
  const safeQuestions = Array.isArray(questions) ? questions : [];

  return (
    <div
      data-testid="qisi-quiz-slide-view"
      className={cn(
        'flex h-full w-full flex-col overflow-hidden bg-[#FFFBF2] text-[#243447] select-none',
        compact ? 'p-3' : 'p-6 sm:p-8',
      )}
    >
      {/* Header Bar */}
      <div className={cn('flex items-center justify-between border-b border-[#E7DEC8]', compact ? 'pb-1.5 mb-2' : 'pb-3 mb-4')}>
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0e7490] font-semibold text-white',
              compact ? 'px-2 py-0.5 text-[9px]' : 'px-3 py-1 text-[13px]',
            )}
          >
            <ClipboardCheck className={compact ? 'size-2.5' : 'size-4'} />
            随堂检测
          </span>
          <h2
            className={cn(
              'truncate font-bold tracking-tight text-[#1E293B]',
              compact ? 'text-[12px]' : 'text-[22px] sm:text-[26px]',
            )}
          >
            {title || '随堂小测与分层挑战'}
          </h2>
        </div>
        {!compact ? (
          <span className="shrink-0 rounded-full bg-[#F2EBE0] px-3 py-1 text-[12px] font-medium text-[#5B6472]">
            共 {safeQuestions.length} 题 · 已揭示 {Math.min(revealedCount, safeQuestions.length)}/{safeQuestions.length}
          </span>
        ) : null}
      </div>

      {/* Questions Body */}
      <div
        className={cn(
          'flex-1 overflow-y-auto pr-1',
          compact ? 'space-y-1.5' : safeQuestions.length <= 2 ? 'space-y-4' : 'space-y-3',
        )}
      >
        {safeQuestions.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            本页暂无测试题内容
          </div>
        ) : (
          safeQuestions.map((q: QuizQuestion, idx: number) => {
            const isRevealed = idx < revealedCount;
            const answerSet = new Set(
              (q.answer ?? []).map((a: string) => String(a).trim().toUpperCase()),
            );
            const typeBadge =
              q.type === 'multiple' ? '多选' : q.type === 'short_answer' ? '解答' : '单选';

            return (
              <div
                key={q.id || idx}
                className={cn(
                  'rounded-2xl border border-[#E5DEC9] bg-white shadow-sm',
                  compact ? 'p-2' : 'p-4 sm:p-5',
                )}
              >
                <div className={cn('flex items-start gap-2', compact ? 'text-[9.5px]' : 'text-[16px] sm:text-[18px]')}>
                  <span
                    className={cn(
                      'mt-0.5 inline-flex shrink-0 items-center justify-center rounded-lg bg-[#0e7490]/12 font-bold text-[#0e7490]',
                      compact ? 'px-1.5 py-0.5 text-[8px]' : 'px-2 py-0.5 text-[12.5px]',
                    )}
                  >
                    Q{idx + 1} · {typeBadge}
                  </span>
                  <div className="min-w-0 flex-1 font-semibold leading-snug text-[#1E293B]">
                    <MathSpan text={q.question} />
                  </div>
                </div>

                {/* Options Grid */}
                {Array.isArray(q.options) && q.options.length > 0 ? (
                  <div
                    className={cn(
                      'grid grid-cols-2',
                      compact ? 'mt-1.5 gap-1' : 'mt-3 gap-2.5',
                    )}
                  >
                    {q.options.map((opt: { label: string; value: string }) => {
                      const key = String(opt.value || '').trim().toUpperCase();
                      const isCorrect = isRevealed && answerSet.has(key);
                      return (
                        <div
                          key={opt.value}
                          className={cn(
                            'flex items-start gap-2 rounded-xl border transition-colors',
                            compact ? 'px-1.5 py-1 text-[8.5px]' : 'px-3 py-2 text-[14.5px] sm:text-[15.5px]',
                            isCorrect
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold'
                              : 'border-slate-200/90 bg-slate-50/70 text-slate-700',
                          )}
                        >
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center justify-center rounded-full font-bold',
                              compact ? 'size-3.5 text-[8px]' : 'size-6 text-[12.5px]',
                              isCorrect
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white text-[#0e7490] ring-1 ring-slate-200',
                            )}
                          >
                            {key}
                          </span>
                          <div className="min-w-0 flex-1 leading-snug">
                            <MathSpan text={opt.label} />
                          </div>
                          {isCorrect && !compact ? (
                            <CheckCircle2 className="size-4 shrink-0 text-emerald-600 mt-0.5" />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                {/* Answer & Analysis Reveal Area */}
                {!compact ? (
                  isRevealed ? (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/85 px-3.5 py-2.5 text-[14px] leading-relaxed text-emerald-950">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                        <CheckCircle2 className="size-4" />
                        <span>
                          参考答案：
                          {q.answer && q.answer.length > 0 ? q.answer.join('、') : '见下方解析'}
                        </span>
                      </div>
                      {q.analysis ? (
                        <div className="mt-1 text-emerald-900/90">
                          <MathSpan text={q.analysis} />
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="mt-2.5 flex items-center gap-1.5 text-[12.5px] text-slate-400">
                      <HelpCircle className="size-3.5" />
                      <span>思考作答中 · 按空格或点击「揭示第 {idx + 1} 题答案」公布解析</span>
                    </div>
                  )
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
