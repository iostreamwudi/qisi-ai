'use client';

import { useMemo } from 'react';
import katex from 'katex';

interface Segment {
  readonly kind: 'text' | 'math';
  readonly value: string;
  readonly display?: boolean;
}

function splitMathSegments(input: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', value: input.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined) {
      segments.push({ kind: 'math', value: match[1].trim(), display: true });
    } else if (match[2] !== undefined) {
      segments.push({ kind: 'math', value: match[2].trim(), display: false });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ kind: 'text', value: input.slice(lastIndex) });
  }
  return segments;
}

export function MathText({
  text,
  className,
}: {
  readonly text: string;
  readonly className?: string;
}) {
  const rendered = useMemo(() => {
    if (!text) return [];
    return splitMathSegments(text).map((seg, idx) => {
      if (seg.kind === 'text') {
        return { key: `t-${idx}`, kind: 'text' as const, content: seg.value };
      }
      try {
        const html = katex.renderToString(seg.value, {
          throwOnError: false,
          displayMode: Boolean(seg.display),
          strict: 'ignore',
        });
        return { key: `m-${idx}`, kind: 'math' as const, content: html };
      } catch {
        return { key: `f-${idx}`, kind: 'text' as const, content: seg.value };
      }
    });
  }, [text]);

  return (
    <span className={className}>
      {rendered.map((item) =>
        item.kind === 'math' ? (
          <span
            key={item.key}
            className="inline-block align-baseline"
            dangerouslySetInnerHTML={{ __html: item.content }}
          />
        ) : (
          <span key={item.key}>{item.content}</span>
        ),
      )}
    </span>
  );
}
