/**
 * Unified, deterministic Math & LaTeX Integrity Layer for Qisi AI / OpenMAIC.
 *
 * Solves the entire class of LLM-generated LaTeX failures across JSON parsing,
 * tool-call payloads, slide elements, prose HTML, lesson plans, and exports:
 *
 * 1. Pre-parse JSON protection (`escapeLatexInJsonStrings`):
 *    Prevents JSON.parse from silently corrupting valid-JSON-escape LaTeX
 *    commands (\frac -> \x0crac, \theta -> \x09heta, \times -> \x09imes,
 *    \beta -> \x08eta, \right -> \x0dight, \neq -> \x0aeq) as well as invalid
 *    JSON escapes (\sin, \sqrt, \alpha, \cdot, etc.).
 *
 * 2. Post-parse recovery (`repairCorruptedLatex`, `cleanStandaloneLatex`):
 *    Recovers control-char corruptions (\x0c, \x09, \x08, \x0d, \x0a) AND
 *    stripped-prefix artifacts (e.g. `rac{2t}{1+t^2}`) even after an upstream
 *    LLM SDK already ran JSON.parse on tool-call arguments.
 *
 * 3. Prose inline-math normalization (`normalizeProseInlineMathHtml`):
 *    Upgrades `$...$`, `$$...$$`, `\(...\)`, `\[...\]`, and bare unwrapped
 *    LaTeX expressions inside `text.content`, `shape.text.content`, and
 *    `table` cell HTML into the canonical `<span data-inline-math="...">`
 *    storage format natively typeset by @openmaic/renderer and exported cleanly
 *    by PPTX / standalone HTML.
 */

const INLINE_MATH_ATTR = 'data-inline-math';

// LaTeX commands whose first letter collides with a valid JSON escape (\b \f \n \r \t).
const JSON_COLLISION_LATEX_RE: Record<string, RegExp> = {
  f: /^(?:rac|orall|lat|rown|box|ootnote)(?![a-zA-Z])/,
  t: /^(?:an|heta|imes|ext(?:bf|it|rm|tt|sf|color|normal)?|au|riangle(?:left|right|q)?|op|ilde|frac|binom|herefore|iny|o(?![a-zA-Z]))/,
  b: /^(?:eta|ar|egin|inom|ig[glmr]?|igg[glmr]?|oldsymbol|oxed|ullet|ackslash|ecause|ot|owtie|f(?=\{|\s)|m(?=\{|\s))/,
  r: /^(?:ho|ight(?:arrow|leftharpoons|harpoons|squigarrow)?|angle|ef|ceil|floor|m(?=\{|\s))/,
  n: /^(?:abla|eq|ewline|mid|less|gtr|sim|subseteq?|vdash|ot(?=\s*(?:=|\\in|\\subset)))/,
};

// Unambiguous LaTeX commands used to detect bare unwrapped formulas in prose HTML.
const RAW_LATEX_COMMAND_RE =
  /\\(?:frac|dfrac|tfrac|sqrt|sum|int|iint|oint|lim|prod|binom|tbinom|vec|overrightarrow|hat|widehat|bar|overline|underline|tilde|widetilde|boxed|begin|end|left|right|times|cdot|div|pm|mp|leq|le|geq|ge|neq|ne|approx|equiv|propto|infty|partial|nabla|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|varpi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|log|ln|lg|exp|to|rightarrow|leftarrow|Rightarrow|Leftarrow|Leftrightarrow|mapsto|in|notin|subset|subseteq|supset|cup|cap|emptyset|varnothing|forall|exists|angle|perp|parallel|triangle|cong|sim|circ|therefore|because|cdots|ldots|vdots|ddots|mathbb|mathrm|mathbf|mathcal|boldsymbol|text|textbf|textit|textrm|displaystyle|quad|qquad)(?![a-zA-Z])/;

// Corrupted stripped-prefix fragments that NEVER occur legitimately in prose.
const MANGLED_LATEX_PREFIX_RE = /(?:^|[\s=+\-(,;:{|<>])(?:rac|ext|oxed|egin|inom)\{|(?:^|[\s=+\-(,;:{|<>])qrt(?:\{|\[)/;

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeBasicHtmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

/**
 * Character-by-character JSON string scanner that safely double-escapes
 * single-backslash LaTeX commands inside JSON string literals BEFORE JSON.parse.
 *
 * - Preserves already-escaped `\\frac`, `\\theta`, `\\n`, `\"`, `\/`, `\uXXXX`.
 * - Preserves normal prose newlines like `\n1. 题目` or `\n下一步`.
 * - Double-escapes BOTH invalid JSON escapes (`\sin`, `\sqrt`, `\alpha`, `\{`)
 *   AND JSON-valid control-escape LaTeX collisions (`\frac`, `\tan`, `\theta`,
 *   `\times`, `\text`, `\beta`, `\begin`, `\boxed`, `\right`, `\rho`, `\neq`, `\nabla`).
 */
export function escapeLatexInJsonStrings(jsonStr: string): string {
  if (!jsonStr || !jsonStr.includes('\\')) return jsonStr;

  let out = '';
  let inString = false;
  const len = jsonStr.length;

  for (let i = 0; i < len; i++) {
    const ch = jsonStr[i];

    if (!inString) {
      out += ch;
      if (ch === '"') inString = true;
      continue;
    }

    if (ch === '"') {
      inString = false;
      out += ch;
      continue;
    }

    if (ch !== '\\') {
      out += ch;
      continue;
    }

    // We are at an unescaped backslash inside a JSON string.
    if (i + 1 >= len) {
      out += '\\\\';
      continue;
    }

    const next = jsonStr[i + 1];

    // Already escaped backslash, quote, or slash -> consume pair verbatim.
    if (next === '\\' || next === '"' || next === '/') {
      out += ch + next;
      i += 1;
      continue;
    }

    // Valid unicode escape \uXXXX -> consume verbatim; otherwise treat \u... (e.g. \underline) as LaTeX.
    if (next === 'u') {
      const hex = jsonStr.slice(i + 2, i + 6);
      if (/^[0-9a-fA-F]{4}$/.test(hex)) {
        out += ch + next;
        i += 1;
        continue;
      }
      out += '\\\\' + next;
      i += 1;
      continue;
    }

    // JSON-valid escapes (\b, \f, \n, \r, \t): check if followed by a known LaTeX command suffix!
    const collisionRe = JSON_COLLISION_LATEX_RE[next];
    if (collisionRe) {
      const tail = jsonStr.slice(i + 2, i + 24);
      if (collisionRe.test(tail)) {
        out += '\\\\' + next;
        i += 1;
        continue;
      }
      // Genuine JSON control escape (\n, \t, \r, etc.)
      out += ch + next;
      i += 1;
      continue;
    }

    // Any other backslash-letter or TeX spacing/brace command (\sin, \cos, \{, \}, \,, \;, \!, \|, \%)
    // is NOT a valid JSON escape — double-escape it so JSON.parse succeeds and preserves the backslash.
    if (/[a-zA-Z{},;:!|%_^~]/.test(next)) {
      out += '\\\\' + next;
      i += 1;
      continue;
    }

    out += ch + next;
    i += 1;
  }

  return out;
}

/**
 * Post-parse recovery for JS strings whose LaTeX commands were corrupted by an
 * upstream JSON.parse (e.g., LLM tool-call arguments parsed by an SDK before
 * reaching our handler) OR had their control characters stripped to spaces.
 */
export function repairCorruptedLatex(input: string): string {
  if (!input) return input;
  // Never touch data URIs or URLs
  if (/^(?:data:|https?:\/\/|blob:|\/stickers\/)/i.test(input.trim())) return input;

  let s = input;

  // 1. Recover ASCII control characters produced by JSON \f, \t, \b, \r, \n
  // eslint-disable-next-line no-control-regex
  s = s.replace(/\x0c(?=(?:rac|orall|lat|rown|box|ootnote)(?![a-zA-Z]))/g, '\\f');
  // eslint-disable-next-line no-control-regex
  s = s.replace(
    /\x09(?=(?:an|heta|imes|ext(?:bf|it|rm|tt|sf|color|normal)?|au|riangle(?:left|right|q)?|op|ilde|frac|binom|herefore|iny|o(?![a-zA-Z])))/g,
    '\\t',
  );
  // eslint-disable-next-line no-control-regex
  s = s.replace(
    /\x08(?=(?:eta|ar|egin|inom|ig[glmr]?|igg[glmr]?|oldsymbol|oxed|ullet|ackslash|ecause|ot|owtie)(?![a-zA-Z]))/g,
    '\\b',
  );
  // eslint-disable-next-line no-control-regex
  s = s.replace(
    /\x0d(?=(?:ho|ight(?:arrow|leftharpoons|harpoons|squigarrow)?|angle|ef|ceil|floor)(?![a-zA-Z]))/g,
    '\\r',
  );
  // eslint-disable-next-line no-control-regex
  s = s.replace(
    /\x0a(?=(?:abla|eq|ewline|mid|less|gtr|sim|subseteq?|vdash|ot(?=\s*(?:=|\\in|\\subset)))(?![a-zA-Z]))/g,
    '\\n',
  );

  // Strip any leftover raw form-feed / backspace characters (never valid in display text)
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\x08\x0c]/g, ' ');

  // 2. Recover already-stripped unambiguous LaTeX command prefixes (e.g. `sin x =  rac{2t}{1+t^2}`)
  s = s.replace(/(^|[\s=+\-(,;:{|<>])rac\{/g, '$1\\frac{');
  s = s.replace(/(^|[\s=+\-(,;:{|<>])qrt(\{|\[)/g, '$1\\sqrt$2');
  s = s.replace(/(^|[\s=+\-(,;:{|<>])ext\{/g, '$1\\text{');
  s = s.replace(/(^|[\s=+\-(,;:{|<>])oxed\{/g, '$1\\boxed{');
  s = s.replace(/(^|[\s=+\-(,;:{|<>])egin\{/g, '$1\\begin{');
  s = s.replace(/(^|[\s=+\-(,;:{|<>])inom\{/g, '$1\\binom{');
  s = s.replace(/(^|[\s=+\-(,;:{|<>])ight(\)|\]|\\\}|\||\.)/g, '$1\\right$2');
  s = s.replace(/(^|[\s=+\-(,;:{|<>])eft(\(|\[|\\\{|\||\.)/g, '$1\\left$2');

  return s;
}

/**
 * Cleans a standalone `type: "latex"` element's formula string before KaTeX
 * rendering or storage. Strips outer math delimiters, repairs control-char
 * corruption, normalizes Unicode minus/spaces, and balances minor brace typos.
 */
export function cleanStandaloneLatex(raw: string): string {
  let s = repairCorruptedLatex(raw).trim();

  // Strip redundant outer math delimiters LLMs sometimes include in `latex` elements
  if (s.startsWith('$$') && s.endsWith('$$') && s.length > 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith('$') && s.endsWith('$') && s.length > 2 && !s.slice(1, -1).includes('$')) {
    s = s.slice(1, -1).trim();
  } else if (s.startsWith('\\[') && s.endsWith('\\]') && s.length > 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith('\\(') && s.endsWith('\\)') && s.length > 4) {
    s = s.slice(2, -2).trim();
  }

  // Normalize Unicode math minus & fullwidth spaces
  s = s
    .replace(/\u2212/g, '-')
    .replace(/\u3000/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .trim();

  // Balance minor unclosed braces (1-3 missing `}`) so KaTeX doesn't fail on a small typo
  let open = 0;
  let close = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') {
      i += 1;
      continue;
    }
    if (s[i] === '{') open += 1;
    else if (s[i] === '}') close += 1;
  }
  if (open > close && open - close <= 3) {
    s += '}'.repeat(open - close);
  }

  return s;
}

function makeInlineMathSpan(rawFormula: string): string {
  const cleaned = cleanStandaloneLatex(decodeBasicHtmlEntities(rawFormula));
  if (!cleaned) return '';
  const escaped = escapeHtmlAttr(cleaned);
  return `<span ${INLINE_MATH_ATTR}="${escaped}">${escaped}</span>`;
}

function wrapBareLatexInPlainSegment(segment: string): string {
  if (!segment) return segment;
  if (!RAW_LATEX_COMMAND_RE.test(segment)) return segment;

  // Split by CJK characters and fullwidth Chinese punctuation while preserving delimiters
  const parts = segment.split(/([\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]+)/);
  if (parts.length === 1) {
    // Pure math / ASCII expression containing explicit LaTeX commands
    const trimmed = segment.trim();
    const lead = segment.slice(0, segment.indexOf(trimmed));
    const trail = segment.slice(segment.indexOf(trimmed) + trimmed.length);
    return `${lead}${makeInlineMathSpan(trimmed)}${trail}`;
  }

  return parts
    .map((part) => {
      if (!part || /^[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]+$/.test(part)) return part;
      if (!RAW_LATEX_COMMAND_RE.test(part)) return part;
      const trimmed = part.trim();
      if (!trimmed) return part;
      const start = part.indexOf(trimmed);
      const lead = part.slice(0, start);
      const trail = part.slice(start + trimmed.length);
      return `${lead}${makeInlineMathSpan(trimmed)}${trail}`;
    })
    .join('');
}

function transformPlainTextSegment(segment: string): string {
  if (!segment) return segment;
  const repaired = repairCorruptedLatex(segment);

  // Convert explicit math delimiters: $$...$$, \[...\], \(...\), and $...$
  // Guard against currency amounts like "$50" (must not start/end with whitespace next to `$`
  // and must not be purely digits/commas without math operators).
  const delimitedRe =
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g;

  let result = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = delimitedRe.exec(repaired)) !== null) {
    const before = repaired.slice(lastIndex, match.index);
    result += wrapBareLatexInPlainSegment(before);

    const rawFormula = match[1] ?? match[2] ?? match[3] ?? match[4] ?? '';
    const isSingleDollar = match[4] !== undefined;
    const looksLikeCurrency =
      isSingleDollar &&
      (/^\s/.test(rawFormula) ||
        /\s$/.test(rawFormula) ||
        /^\d[\d,.]*(?:\s*(?:元|美元|万|亿|USD|RMB))?$/i.test(rawFormula.trim()));

    if (looksLikeCurrency || !rawFormula.trim()) {
      // Only consume the opening `$` so a stray currency `$50` never swallows a later `$formula$`!
      if (isSingleDollar) {
        result += '$';
        lastIndex = match.index + 1;
        delimitedRe.lastIndex = lastIndex;
        continue;
      }
      result += match[0];
    } else {
      result += makeInlineMathSpan(rawFormula);
    }

    lastIndex = match.index + match[0].length;
  }

  result += wrapBareLatexInPlainSegment(repaired.slice(lastIndex));
  return result;
}

/**
 * Normalizes prose HTML (`text.content`, `shape.text.content`, `table` cells):
 * 1. Repairs any corrupted `data-inline-math="..."` spans already present.
 * 2. Repairs control-char/stripped LaTeX in text nodes outside HTML tags.
 * 3. Upgrades `$...$`, `$$...$$`, `\(...\)`, `\[...\]`, AND bare unwrapped
 *    LaTeX formulas into `<span data-inline-math="...">...</span>` so
 *    @openmaic/renderer typesets them cleanly with KaTeX!
 */
export function normalizeProseInlineMathHtml(html: string): string {
  if (!html || typeof html !== 'string') return html;

  // Step 1: Repair any existing data-inline-math spans and replace them with placeholders
  // so we never double-wrap them.
  const preservedSpans: string[] = [];
  const placeholderPrefix = '\uE000QISI_INLINE_MATH_';
  const existingMathSpanRe =
    /<span\b[^>]*\bdata-inline-math="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi;

  const withPlaceholders = html.replace(existingMathSpanRe, (_full, attrVal: string) => {
    const idx = preservedSpans.length;
    preservedSpans.push(makeInlineMathSpan(attrVal));
    return `${placeholderPrefix}${idx}\uE001`;
  });

  // Step 2: Walk HTML tags vs text nodes so attributes & CSS styles are never touched
  const tokens = withPlaceholders.split(/(<[^>]+>)/g);
  const transformed = tokens
    .map((token) => {
      if (!token || (token.startsWith('<') && token.endsWith('>'))) return token;
      // Split around placeholders so placeholders stay intact
      if (token.includes(placeholderPrefix)) {
        return token
          .split(/(\uE000QISI_INLINE_MATH_\d+\uE001)/g)
          .map((sub) => (sub.startsWith(placeholderPrefix) ? sub : transformPlainTextSegment(sub)))
          .join('');
      }
      return transformPlainTextSegment(token);
    })
    .join('');

  // Step 3: Restore preserved inline-math spans
  return transformed.replace(/\uE000QISI_INLINE_MATH_(\d+)\uE001/g, (_m, idxStr: string) => {
    const idx = Number(idxStr);
    return preservedSpans[idx] ?? '';
  });
}

/**
 * Checks whether prose HTML STILL leaks raw unrendered LaTeX or control-char
 * mangled commands outside `<span data-inline-math="...">`.
 */
export function hasUnrenderedRawLatexInHtml(html: string): boolean {
  if (!html || typeof html !== 'string') return false;
  const withoutMathSpans = html.replace(
    /<span\b[^>]*\bdata-inline-math="[^"]*"[^>]*>[\s\S]*?<\/span>/gi,
    '',
  );
  const plain = withoutMathSpans.replace(/<[^>]+>/g, ' ');
  return (
    RAW_LATEX_COMMAND_RE.test(plain) ||
    MANGLED_LATEX_PREFIX_RE.test(plain) ||
    // eslint-disable-next-line no-control-regex
    /[\x08\x0c]/.test(plain)
  );
}

/**
 * Recursively repairs control-character corrupted LaTeX strings inside parsed
 * JSON objects (e.g., lesson plans, tool call arguments, rescue payloads).
 */
export function deepRepairLatexInObject<T>(value: T): T {
  if (typeof value === 'string') {
    return repairCorruptedLatex(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepRepairLatexInObject(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === 'src' || k === 'path' || k === 'id' || k === 'url') {
        out[k] = v;
      } else {
        out[k] = deepRepairLatexInObject(v);
      }
    }
    return out as T;
  }
  return value;
}
