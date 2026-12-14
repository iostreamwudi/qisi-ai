/**
 * Qisi AI v3.0 — Volcengine Agent Plan Seedream 5.0 Illustrator.
 *
 * CRITICAL BILLING SAFETY RULE:
 *   ONLY calls `https://ark.cn-beijing.volces.com/api/plan/v3/images/generations`
 *   (the Volcengine Agent Plan endpoint). NEVER calls `/api/v3` so it can never
 *   incur unexpected out-of-plan pay-per-call charges!
 *
 *   When `ARK_PLAN_API_KEY` is not yet configured (or when the server holds a
 *   Coding Plan key that returns 401/403 on `/api/plan/v3`), this service enters
 *   a 10-minute cooldown and returns `null` in 0ms so `k12-award-slide-compiler`
 *   cleanly uses our built-in multi-layered SVG scene illustrations.
 */

import type { GradeBand } from '@openmaic/generation';

const DEFAULT_AGENT_PLAN_BASE_URL = 'https://ark.cn-beijing.volces.com/api/plan/v3';
const DEFAULT_IMAGE_MODEL = 'doubao-seedream-5.0-flash';
const REQUEST_TIMEOUT_MS = 25_000;
const AUTH_COOLDOWN_MS = 10 * 60 * 1000;

let authDisabledUntil = 0;

function resolveSafePlanBaseUrl(): string {
  const raw = (process.env.ARK_PLAN_BASE_URL || DEFAULT_AGENT_PLAN_BASE_URL).trim().replace(/\/+$/, '');
  // Hard safety guard: strictly forbid calling bare /api/v3 (out-of-plan billing!)
  if (/\/api\/v3$/i.test(raw)) {
    return DEFAULT_AGENT_PLAN_BASE_URL;
  }
  return raw;
}

function resolvePlanApiKey(): string {
  const explicitPlanKey = (process.env.ARK_PLAN_API_KEY || '').trim();
  if (explicitPlanKey) return explicitPlanKey;
  if (process.env.ARK_ENABLE_PLAN_IMAGE === 'true') {
    return (process.env.ARK_API_KEY || '').trim();
  }
  return '';
}

function buildStyledPrompt(rawPrompt: string, gradeBand?: GradeBand): string {
  const cleaned = rawPrompt.trim().replace(/\s+/g, ' ').slice(0, 320);
  const styleSuffix =
    gradeBand === 'elementary'
      ? '，温暖水彩儿童绘本插画风格，色彩柔和明亮，构图居中简洁，纸张微质感，画面中严格不要出现任何文字、数字、字母或水印'
      : gradeBand === 'high'
        ? '，高级现代学术杂志编辑插画风，象牙白与雾霾蓝克制色调，光影细腻干净，构图留白优雅，画面中严格不要出现任何文字、数字、公式或水印'
        : '，现代科普教育绘本编辑插画风，清新明快薄荷与晴空色调，线条利落光影自然，画面中严格不要出现任何文字、数字或水印';
  return `${cleaned}${styleSuffix}`;
}

export interface SeedreamIllustrationOptions {
  prompt: string;
  gradeBand?: GradeBand;
  aspect?: '16:9' | '4:3' | '3:4';
}

export async function generateSeedreamIllustration(
  opts: SeedreamIllustrationOptions,
): Promise<string | null> {
  if (!opts.prompt || !opts.prompt.trim()) return null;
  if (Date.now() < authDisabledUntil) return null;

  const apiKey = resolvePlanApiKey();
  if (!apiKey) return null;

  const baseUrl = resolveSafePlanBaseUrl();
  const model = (process.env.ARK_IMAGE_MODEL || DEFAULT_IMAGE_MODEL).trim();
  const size =
    opts.aspect === '3:4'
      ? '896x1152'
      : opts.aspect === '4:3'
        ? '1152x896'
        : '1280x720';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl}/images/generations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        prompt: buildStyledPrompt(opts.prompt, opts.gradeBand),
        size,
        response_format: 'b64_json',
        watermark: false,
      }),
      signal: controller.signal,
    });

    if (res.status === 401 || res.status === 403 || res.status === 404) {
      // Coding Plan key or disabled model — cool down so subsequent slides don't stall
      authDisabledUntil = Date.now() + AUTH_COOLDOWN_MS;
      console.warn(
        `[seedream-illustrator] Agent Plan image endpoint returned HTTP ${res.status}; falling back to SVG scene illustrations for 10m.`,
      );
      return null;
    }

    if (!res.ok) {
      console.warn(`[seedream-illustrator] HTTP ${res.status} from ${baseUrl}/images/generations`);
      return null;
    }

    const payload = (await res.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const first = payload?.data?.[0];
    if (first?.b64_json && first.b64_json.length > 200) {
      const b64 = first.b64_json;
      const mime = b64.startsWith('/9j/')
        ? 'image/jpeg'
        : b64.startsWith('UklGR')
          ? 'image/webp'
          : 'image/png';
      return `data:${mime};base64,${b64}`;
    }
    if (first?.url && /^https?:\/\//i.test(first.url)) {
      return first.url;
    }
    return null;
  } catch (err) {
    if ((err as { name?: string })?.name !== 'AbortError') {
      console.warn(
        `[seedream-illustrator] Generation error, using SVG scene fallback:`,
        err instanceof Error ? err.message : String(err),
      );
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function resetSeedreamAuthCooldown(): void {
  authDisabledUntil = 0;
}
