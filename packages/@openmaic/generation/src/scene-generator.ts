/**
 * Stage 2: Scene content and action generation.
 *
 * Generates full scenes (slide/quiz/interactive/pbl with actions)
 * from scene outlines.
 */

import { validateShapeGeometry, shapeToTextFallback } from '@openmaic/geometry';
import { nanoid } from 'nanoid';
import katex from 'katex';
import type {
  Action,
  PBLProject,
  PPTElement,
  PPTShapeElement,
  QuizQuestion,
  SlideBackground,
  WidgetType,
} from '@openmaic/dsl';
import { isWidgetType, normalizeElement, safeKatexOptions } from '@openmaic/dsl';
import { MAX_VISION_IMAGES } from './constants.js';
import {
  formatImageDescription,
  formatImagePlaceholder,
  partitionImagesForVision,
} from './outline-formatters.js';
import type {
  ImageMapping,
  PdfImage,
  SceneOutline,
  UserRequirements,
  WidgetOutline,
} from './outline-types.js';
import { DEFAULT_LANGUAGE_DIRECTIVE } from './outline-generator.js';
import { postProcessInteractiveHtml } from './interactive-post-processor.js';
import { findInteractiveScriptSyntaxFailure } from './interactive-script-validator.js';
import { parseActionsFromStructuredOutput } from './action-parser.js';
import { parseJsonResponse } from './json-repair.js';
import { cleanStandaloneLatex } from './latex-sanitizer.js';
import {
  detectSlideIntegrityIssues,
  sanitizeSlideElements,
} from './slide-layout-sanitizer.js';
import { resolveStickerReference, type SlideVisualThemeId } from './slide-visual-themes.js';
import {
  AWARD_SLIDE_TEMPLATES_PROMPT,
  compileAwardSlideSpec,
  isAwardSlideSpec,
  type GradeBand,
} from './k12-award-slide-compiler.js';
import {
  buildCourseContext,
  formatAgentsForPrompt,
  formatTeacherPersonaForPrompt,
} from './prompt-formatters.js';
import type { PromptId } from './prompts/types.js';
import { buildPrompt, PROMPT_IDS } from './prompts/index.js';
import { buildSlideContentPrompt } from './scene-prompts.js';
import {
  formatAdditionalWidgetRequirements,
  formatWidgetVariables,
  resolveWidgetDesignIdea,
} from './widget-outline-format.js';
import type {
  GeneratedInteractiveContent,
  GeneratedPBLContent,
  GeneratedQuizContent,
  GeneratedSlideContent,
  WidgetConfig,
} from './scene-types.js';
import type {
  AgentInfo,
  SceneGenerationContext,
  GeneratedSlideData,
  AICallFn,
} from './pipeline-types.js';
import { noopGenerationLogger, type GenerationLogger } from './logger.js';
import { isAbortError } from './generation-retry.js';
import { generatePBLV2ProjectSingleCall } from './pbl/planner-single-call.js';
import { PlannerV2Error } from './pbl/planner-core.js';
import type { PBLPlannerV2Input } from './pbl/types.js';

function isGeneratedMediaPlaceholder(value: string | undefined): value is string {
  return !!value && /^gen_(img|vid)_[\w-]+$/i.test(value);
}

const INTERACTIVE_WIDGET_ACTIONS = [
  'widget_highlight',
  'widget_setState',
  'widget_annotation',
  'widget_reveal',
];

// ── Options interfaces for scene generation functions ──

export type SceneContentFailureCode = 'prompt-unavailable' | 'invalid-model-output';

export interface SceneContentFailure {
  code: SceneContentFailureCode;
  message?: string;
}

export interface SceneContentOptions {
  assignedImages?: PdfImage[];
  imageMapping?: ImageMapping;
  visionEnabled?: boolean;
  generatedMediaMapping?: ImageMapping;
  /**
   * Pre-resolved bytes for the vision slice (RFC #1153 part 2, N3). The app's
   * scene-content route resolves the slice's allocated asset ids server-side
   * BEFORE calling the generator so the attachment bytes are settled before
   * prompt assembly; when provided, the LLM message's vision images are built
   * from these (matched to the slice ids), so the caller's aiCall resolution
   * becomes a defensive no-op. Absent (package consumers, browser-backed
   * runs), the srcs are derived from `imageMapping` exactly as before.
   */
  resolvedVisionImages?: Array<{ id: string; src: string; width?: number; height?: number }>;
  agents?: AgentInfo[];
  languageDirective?: string;
  /** Authoritative UI locale selected by the user, consumed by the PBL v2 planner. */
  targetLanguage?: string;
  /** Original course request/profile, used by PBL v2 for explicit learner-level signals. */
  userRequirements?: UserRequirements;
  allowProceduralSkill?: boolean;
  /**
   * Natural-language edit instruction for whole-slide regeneration (MAIC Editor
   * agent `regenerate_scene`). When set, the slide content prompt switches to
   * EDIT MODE. slide-only; ignored by other scene types.
   */
  editDirective?: string;
  /**
   * The current slide content, fed as the edit baseline so content-specific
   * instructions operate on the real slide rather than re-rolling from outline.
   * Only consumed by the slide branch alongside `editDirective`.
   */
  baselineContent?: GeneratedSlideContent;
  /** Optional host fallback for the app-only loop planner. */
  pblLoopFallback?: (input: PBLPlannerV2Input) => Promise<PBLProject>;
  /**
   * Optional AI illustration generator (e.g. Volcengine Agent Plan Seedream 5.0 Flash)
   * invoked by the v3.0 Award-Winning K12 Slide Compiler for hero/scenario/poetry slides.
   */
  generateIllustration?: (opts: {
    prompt: string;
    gradeBand?: GradeBand;
    aspect?: '16:9' | '4:3' | '3:4';
  }) => Promise<string | null>;
  /** Optional explicit visual theme override for the Award Slide Compiler. */
  preferredThemeId?: SlideVisualThemeId;
  onFailure?: (failure: SceneContentFailure) => void;
  logger?: GenerationLogger;
}

export interface SceneActionsOptions {
  ctx?: SceneGenerationContext;
  agents?: AgentInfo[];
  userProfile?: string;
  languageDirective?: string;
  logger?: GenerationLogger;
}

// ==================== Backward Compatibility Helpers ====================

/**
 * Convert legacy interactiveConfig to unified widget fields
 * For backward compatibility with old classrooms
 */
function convertInteractiveConfigToWidget(
  outline: SceneOutline,
  log: GenerationLogger,
): SceneOutline {
  const config = outline.interactiveConfig;
  if (!config) {
    log.warn(
      `Interactive outline missing both widget and interactiveConfig, falling back to simulation`,
    );
    return {
      ...outline,
      widgetType: 'simulation' as WidgetType,
      widgetOutline: { concept: outline.title },
    };
  }

  const widgetType = inferWidgetType(
    config.subject || '',
    config.conceptName,
    config.designIdea || '',
  );

  log.info(`Converting interactiveConfig to widget: ${widgetType} for "${outline.title}"`);

  return {
    ...outline,
    widgetType,
    widgetOutline: buildWidgetOutline(widgetType, config),
  };
}

/**
 * Infer widget type from concept characteristics
 */
function inferWidgetType(subject: string, concept: string, designIdea: string): WidgetType {
  const text = (subject + ' ' + concept + ' ' + designIdea).toLowerCase();

  // Rule-based inference
  if (
    /physics|chemistry|力学|化学|运动|反应|force|motion|equilibrium|wave|电路|circuit/.test(text)
  ) {
    return 'simulation';
  }
  if (/programming|code|algorithm|编程|算法|python|javascript|function|代码/.test(text)) {
    return 'code';
  }
  if (/process|workflow|步骤|流程|逻辑|step|flow|系统|system/.test(text)) {
    return 'diagram';
  }
  if (
    /biology|anatomy|cell|molecular|生物|细胞|分子|3d|三维|solar|planet|skeleton|organ/.test(text)
  ) {
    return 'visualization3d';
  }
  if (/game|quiz|practice|练习|游戏|puzzle|match|challenge|挑战/.test(text)) {
    return 'game';
  }

  // Default fallback
  return 'simulation';
}

/**
 * Build widgetOutline from interactiveConfig for backward compatibility
 */
function buildWidgetOutline(
  widgetType: WidgetType,
  config: { conceptName: string; conceptOverview: string; designIdea: string },
): WidgetOutline {
  const base: WidgetOutline = { concept: config.conceptName };

  switch (widgetType) {
    case 'simulation':
      // Try to extract variables from designIdea
      const varMatch = config.designIdea.match(/variables|参数|调整|adjust|slider/i);
      return { ...base, keyVariables: varMatch ? [] : undefined };
    case 'diagram':
      return { ...base, diagramType: 'flowchart' };
    case 'code':
      return { ...base, language: 'python' };
    case 'game':
      return { ...base, gameType: 'quiz' };
    case 'visualization3d':
      return { ...base, visualizationType: 'custom', objects: [] };
    default:
      return base;
  }
}

/**
 * Step 3.1: Generate content based on outline
 */
export async function generateSceneContent(
  outline: SceneOutline,
  aiCall: AICallFn,
  options: SceneContentOptions = {},
): Promise<
  | GeneratedSlideContent
  | GeneratedQuizContent
  | GeneratedInteractiveContent
  | GeneratedPBLContent
  | null
> {
  const log = options.logger ?? noopGenerationLogger;
  const {
    assignedImages,
    imageMapping,
    visionEnabled,
    generatedMediaMapping,
    resolvedVisionImages,
    agents,
    languageDirective,
    targetLanguage,
    userRequirements,
    allowProceduralSkill = false,
    editDirective,
    baselineContent,
  } = options;

  // Unified path for interactive scenes (both normal and ultra mode)
  if (outline.type === 'interactive') {
    // Backward compatibility: convert legacy interactiveConfig
    if (!outline.widgetType && outline.interactiveConfig) {
      log.info(`Converting legacy interactiveConfig for: ${outline.title}`);
      outline = convertInteractiveConfigToWidget(outline, log);
    }

    // If still no widgetType after conversion, fallback to simulation
    if (!outline.widgetType) {
      log.warn(
        `Interactive outline "${outline.title}" has no widgetType, falling back to simulation`,
      );
      outline = {
        ...outline,
        widgetType: 'simulation' as WidgetType,
        widgetOutline: { concept: outline.title },
      };
    }

    // Route to widget generation (handles all 5 types)
    return generateWidgetContent(outline, aiCall, languageDirective, {
      allowProceduralSkill,
      logger: log,
      onFailure: options.onFailure,
    });
  }

  switch (outline.type) {
    case 'slide':
      return generateSlideContent(
        outline,
        aiCall,
        assignedImages,
        imageMapping,
        visionEnabled,
        generatedMediaMapping,
        resolvedVisionImages,
        agents,
        languageDirective,
        editDirective,
        baselineContent,
        log,
        options.onFailure,
        {
          userRequirements,
          generateIllustration: options.generateIllustration,
          preferredThemeId: options.preferredThemeId,
        },
      );
    case 'quiz':
      return generateQuizContent(outline, aiCall, languageDirective, log, options.onFailure);
    case 'pbl':
      return generatePBLSceneContent(
        outline,
        aiCall,
        languageDirective,
        targetLanguage,
        userRequirements,
        options.pblLoopFallback,
        log,
      );
    default:
      return null;
  }
}

/**
 * Check if a string looks like an image ID (e.g., "img_1", "img_2")
 * rather than a base64 data URL or actual URL
 *
 * This function distinguishes between:
 * - Image IDs: "img_1", "img_2", etc. → returns true
 * - Base64 data URLs: "data:image/..." → returns false
 * - HTTP URLs: "http://...", "https://..." → returns false
 * - Relative paths: "/images/..." → returns false
 */
function isImageIdReference(value: string): boolean {
  if (!value) return false;
  // Exclude real URLs and paths
  if (value.startsWith('data:')) return false;
  if (value.startsWith('http://') || value.startsWith('https://')) return false;
  if (value.startsWith('/')) return false; // Relative paths
  // Match image ID format: img_1, img_2, etc.
  return /^img_\d+$/i.test(value);
}

/**
 * Resolve image ID references in src field to the mapping's payload.
 *
 * AI generates: { type: "image", src: "img_1", ... }
 * This function replaces: { type: "image", src: "<imageMapping[src]>", ... }
 *
 * Design rationale (Plan B):
 * - Simpler: AI only needs to know one field (src)
 * - Consistent: Generated JSON structure matches final PPTImageElement
 * - Intuitive: src is the image source, first as ID then as actual URL
 * - Less prompt complexity: No need to explain imageId vs src distinction
 *
 * The mapping VALUE is written verbatim, so the transport is decided entirely
 * by the caller's `imageMapping` shape — no flag threading into this package
 * (RFC #1153 part 2 B): a browser-backed mapping carries base64 data URLs and
 * the element src becomes the data URL exactly as before; a server-backed
 * mapping carries allocated pool asset ids and the element src becomes the
 * asset id, which the renderer resolves through the pool registry.
 */
export function resolveImageIds(
  elements: GeneratedSlideData['elements'],
  imageMapping?: ImageMapping,
  generatedMediaMapping?: ImageMapping,
  log: GenerationLogger = noopGenerationLogger,
): GeneratedSlideData['elements'] {
  return elements
    .map((el) => {
      if (el.type === 'image') {
        if (!('src' in el)) {
          log.warn(`Image element missing src, removing element`);
          return null; // Remove invalid image elements
        }
        const src = el.src as string;

        // Verified local cute vector sticker (`/stickers/<id>.svg` or `sticker:<id>`)
        const resolvedSticker = resolveStickerReference(src);
        if (resolvedSticker === null) {
          log.warn(`Unknown sticker reference "${src}", removing element`);
          return null;
        }
        if (typeof resolvedSticker === 'string') {
          return { ...el, src: resolvedSticker, fixedRatio: true };
        }

        // If src is an image ID reference, replace with actual URL
        if (isImageIdReference(src)) {
          if (!imageMapping || !imageMapping[src]) {
            log.warn(`No mapping for image ID: ${src}, removing element`);
            return null; // Remove invalid image elements
          }
          log.debug(`Resolved image ID "${src}" to its mapped source`);
          return { ...el, src: imageMapping[src] };
        }

        // Generated image reference — keep as placeholder for async backfill
        if (isGeneratedMediaPlaceholder(src)) {
          if (generatedMediaMapping && generatedMediaMapping[src]) {
            log.debug(`Resolved generated image ID "${src}" to URL`);
            return { ...el, src: generatedMediaMapping[src] };
          }
          // Keep element with placeholder ID — frontend renders skeleton
          log.debug(`Keeping generated image placeholder: ${src}`);
          return el;
        }
      }

      if (el.type === 'video') {
        const mediaRef = (el as Record<string, unknown>).mediaRef;
        if (!('src' in el) && typeof mediaRef !== 'string') {
          log.warn(`Video element missing src, removing element`);
          return null;
        }
        const src = el.src as string;
        if (isGeneratedMediaPlaceholder(src)) {
          if (generatedMediaMapping && generatedMediaMapping[src]) {
            log.debug(`Resolved generated video ID "${src}" to URL`);
            return { ...el, src: generatedMediaMapping[src] };
          }
          // Keep element with placeholder ID — frontend renders skeleton
          log.debug(`Keeping generated video placeholder: ${src}`);
          return el;
        }
      }

      return el;
    })
    .filter((el): el is NonNullable<typeof el> => el !== null);
}

function normalizeGeneratedVideoRefs(
  elements: GeneratedSlideData['elements'],
  generatedVideoEntries: SceneOutline['mediaGenerations'] = [],
  log: GenerationLogger = noopGenerationLogger,
): GeneratedSlideData['elements'] {
  const validRefs = generatedVideoEntries
    .filter((mg) => mg.type === 'video')
    .map((mg) => mg.elementId);

  const validRefSet = new Set(validRefs);
  const onlyRef = validRefs.length === 1 ? validRefs[0] : undefined;

  return elements
    .map((el) => {
      if (el.type !== 'video') return el;

      const videoEl = { ...el } as Record<string, unknown>;
      const mediaRef = typeof videoEl.mediaRef === 'string' ? videoEl.mediaRef : undefined;
      const src = typeof videoEl.src === 'string' ? videoEl.src : undefined;
      const hasGeneratedSrc = isGeneratedMediaPlaceholder(src);
      const hasDirectSrc = !!src && !hasGeneratedSrc;

      if (hasDirectSrc) {
        if (mediaRef) delete videoEl.mediaRef;
        return videoEl as typeof el;
      }

      if (mediaRef && validRefSet.has(mediaRef)) {
        if (hasGeneratedSrc) delete videoEl.src;
        return videoEl as typeof el;
      }

      if (src && validRefSet.has(src)) {
        videoEl.mediaRef = src;
        delete videoEl.src;
        return videoEl as typeof el;
      }

      if ((mediaRef || hasGeneratedSrc) && onlyRef) {
        log.warn(`Correcting generated video reference "${mediaRef || src}" to "${onlyRef}"`);
        videoEl.mediaRef = onlyRef;
        if (hasGeneratedSrc) delete videoEl.src;
        return videoEl as typeof el;
      }

      if (mediaRef || hasGeneratedSrc) {
        log.warn(`Invalid generated video reference "${mediaRef || src}", removing element`);
        return null;
      }

      return el;
    })
    .filter((el): el is NonNullable<typeof el> => el !== null);
}

/**
 * Fill required element fields the model may have left off, plus image
 * aspect-ratio reconciliation.
 *
 * The default-filling / geometry-derivation / malformed-input coercion is now
 * owned by the DSL contract — `normalizeElement` from `@openmaic/dsl` — rather
 * than duplicated imperatively here (it fills the same canonical defaults,
 * derives a line's `start`/`end` and a shape's `viewBox`/`path` from the box,
 * and fails loud on a present-but-wrong-typed field instead of silently
 * resetting it). Image aspect-ratio reconciliation stays here: it depends on the
 * resolved PDF asset's real dimensions, which is producer-specific data the DSL
 * deliberately does not own.
 */
function fixElementDefaults(
  elements: GeneratedSlideData['elements'],
  assignedImages?: PdfImage[],
  log: GenerationLogger = noopGenerationLogger,
): GeneratedSlideData['elements'] {
  // Index assigned images by id once (O(m)) so the per-image-element lookup
  // below is O(1) instead of a `.find` nested inside this map (which made the
  // pass O(elements × images)).
  const imageMetaById = new Map((assignedImages ?? []).map((img) => [img.id, img]));

  return elements
    .map((el) => {
      // `normalizeElement` fails loud on malformed input (an unknown element
      // type, a present-but-wrong-typed required field, a legacy string
      // `viewBox`). This pass runs on unreliable model output, so repair or
      // drop — never keep a malformed element:
      // 1. Repair: a JSON `null` from the model means "absent" — strip nulls so
      //    normalize treats the field as missing and fills/derives it, instead
      //    of failing on a wrong-typed null (`start: null`, `text: null`, …).
      // 2. Recover shape labels with the shared bounded text projection; discard
      //    other elements when normalization still fails. Keeping
      //    the raw element would hand the malformed payload to consumers that
      //    read it unguarded (getElementRange / BaseLineElement / the PPTX
      //    exporter index straight into `start[0]`), crashing playback or
      //    export over a single bad element. Losing one element degrades the
      //    slide; keeping it can take down the whole scene.
      let normalized: PPTElement;
      try {
        normalized = normalizeElement(stripNulls(el));
      } catch (err) {
        log.warn(
          `Malformed generated element: ${err instanceof Error ? err.message : String(err)}`,
        );
        // The same recovery also handles malformed required path/viewBox types.
        return el && typeof el === 'object' && el.type === 'shape'
          ? shapeToTextFallback(el as unknown as PPTShapeElement)
          : null;
      }

      if (normalized.type === 'shape') {
        const validation = validateShapeGeometry(normalized);
        if (!validation.ok) {
          const { field, position, message } = validation.error;
          log.warn(
            `Invalid generated shape; using text fallback when a label exists: ${field}${position === undefined ? '' : ` at ${position}`}: ${message}`,
          );
          return shapeToTextFallback(normalized);
        }
      }

      // Ordinary model-authored text stays upright. Shape recovery returns
      // above, preserving the original shape label's rotation in its text box.
      if (normalized.type === 'text') normalized = { ...normalized, rotate: 0 };

      // Fit the image box to the assigned PDF image's real aspect ratio (`src` is
      // still the img_id at this point). Producer-specific, so it lives here, not
      // in the DSL's normalize.
      if (normalized.type === 'image' && assignedImages && typeof normalized.src === 'string') {
        const imgMeta = imageMetaById.get(normalized.src);
        if (imgMeta?.width && imgMeta?.height) {
          const knownRatio = imgMeta.width / imgMeta.height;
          const curW = normalized.width || 400;
          const curH = normalized.height || 300;
          if (Math.abs(curW / curH - knownRatio) / knownRatio > 0.1) {
            // Contain-fit (like `object-fit: contain`): the largest box with the
            // real ratio inside the model's box, centered in it. Never grows past
            // the model's box, so it cannot cover the elements laid out around it.
            const fitByWidth = curW / curH < knownRatio;
            const newW = fitByWidth ? curW : Math.round(curH * knownRatio);
            const newH = fitByWidth ? Math.round(curW / knownRatio) : curH;
            return {
              ...normalized,
              left: Math.round((normalized.left ?? 0) + (curW - newW) / 2),
              top: Math.round((normalized.top ?? 0) + (curH - newH) / 2),
              width: newW,
              height: newH,
            };
          }
        }
      }

      return normalized;
    })
    .filter((el) => el !== null) as unknown as GeneratedSlideData['elements'];
}

/**
 * Drop `null`-valued properties (recursively, through plain objects) so the DSL
 * normalizer sees them as absent and fills/derives defaults. Models emit JSON
 * `null` for "no value"; the contract treats a present-but-null field as
 * malformed. Arrays are left untouched — a `null` inside a tuple (`[null, 5]`)
 * is genuinely malformed, not an absent field.
 */
function stripNulls(el: unknown): unknown {
  if (Array.isArray(el) || typeof el !== 'object' || el === null) return el;
  return Object.fromEntries(
    Object.entries(el)
      .filter(([, v]) => v !== null)
      .map(([k, v]) => [k, stripNulls(v)]),
  );
}

/**
 * Process LaTeX elements: sanitize corrupted JSON escapes & delimiters,
 * then render latex string to HTML using KaTeX with strict validation + safe repair.
 * Fills in latex (cleaned), html, and fixedRatio fields.
 */
export function processLatexElements(
  elements: GeneratedSlideData['elements'],
  log: GenerationLogger = noopGenerationLogger,
): GeneratedSlideData['elements'] {
  return elements
    .map((el) => {
      if (el.type !== 'latex') return el;

      const rawLatex = el.latex as string | undefined;
      if (!rawLatex) {
        log.warn('Latex element missing latex string, removing');
        return null;
      }

      const cleanedLatex = cleanStandaloneLatex(rawLatex);
      if (!cleanedLatex) {
        log.warn('Latex element empty after cleaning, removing');
        return null;
      }

      const renderStrict = (src: string) =>
        katex.renderToString(
          src,
          safeKatexOptions({
            throwOnError: true,
            displayMode: true,
            output: 'html',
          }),
        );

      try {
        const html = renderStrict(cleanedLatex);
        return {
          ...el,
          latex: cleanedLatex,
          html,
          fixedRatio: true,
        };
      } catch {
        // Secondary safe syntax repair (Chinese punctuation inside math, stray %, unsupported \displaystyle)
        const rescued = cleanedLatex
          .replace(/，/g, ', ')
          .replace(/；/g, '; ')
          .replace(/（/g, '(')
          .replace(/）/g, ')')
          .replace(/(?<!\\)%/g, '\\%');
        try {
          const html = renderStrict(rescued);
          log.info(`Recovered LaTeX syntax via secondary repair: "${rescued.slice(0, 60)}"`);
          return {
            ...el,
            latex: rescued,
            html,
            fixedRatio: true,
          };
        } catch (err) {
          log.warn(`Failed strict KaTeX render for "${cleanedLatex}":`, err);
          try {
            const html = katex.renderToString(
              rescued,
              safeKatexOptions({
                throwOnError: false,
                displayMode: true,
                output: 'html',
              }),
            );
            return {
              ...el,
              latex: rescued,
              html,
              fixedRatio: true,
            };
          } catch {
            return null;
          }
        }
      }
    })
    .filter((el): el is NonNullable<typeof el> => el !== null);
}

/**
 * Generate slide content
 */
async function generateSlideContent(
  outline: SceneOutline,
  aiCall: AICallFn,
  assignedImages?: PdfImage[],
  imageMapping?: ImageMapping,
  visionEnabled?: boolean,
  generatedMediaMapping?: ImageMapping,
  resolvedVisionImages?: Array<{ id: string; src: string; width?: number; height?: number }>,
  agents?: AgentInfo[],
  languageDirective?: string,
  editDirective?: string,
  baselineContent?: GeneratedSlideContent,
  log: GenerationLogger = noopGenerationLogger,
  onFailure?: (failure: SceneContentFailure) => void,
  awardOptions?: Pick<SceneContentOptions, 'userRequirements' | 'generateIllustration' | 'preferredThemeId'>,
): Promise<GeneratedSlideContent | null> {
  // Build assigned images description for the prompt
  let assignedImagesText = '无可用图片，禁止插入任何 image 元素';
  let visionImages: Array<{ id: string; src: string }> | undefined;

  if (assignedImages && assignedImages.length > 0) {
    // The partition is the shared ordering (RFC #1153 part 2, N3): the app's
    // scene-content route pre-resolves the SAME `withSrc` candidates in this
    // order, so the slice below can never admit an image the route has not
    // resolved. `visionEnabled && imageMapping` off → every image is a plain
    // text description listed in the ORIGINAL full vision-priority
    // interleaved order (`sorted` — the pre-partition `sortedAssignedImages`
    // order), NOT the slices-concatenated order, so a non-vision run with a
    // mapping present (a non-vision model on a server-backed deployment) sees
    // exactly the text ordering it saw before the partition refactor.
    const { sorted, visionSlice, textOnlySlice, noSrcImages } = partitionImagesForVision(
      assignedImages,
      imageMapping,
      MAX_VISION_IMAGES,
    );
    if (visionEnabled && imageMapping) {
      // Vision mode: split into vision images and text-only
      const visionDescriptions = visionSlice.map((img) => formatImagePlaceholder(img));
      const textDescriptions = [...textOnlySlice, ...noSrcImages].map((img) =>
        formatImageDescription(img),
      );
      assignedImagesText = [...visionDescriptions, ...textDescriptions].join('\n');

      // When the route pre-resolved the slice, its resolved bytes are used
      // verbatim (matched to the slice ids), so the caller's aiCall resolution
      // is a defensive no-op; otherwise fall back to the mapping src (an
      // allocated id the caller's aiCall resolves at prompt-assembly time).
      const resolvedById = new Map(
        (resolvedVisionImages ?? []).map((img) => [img.id, img] as const),
      );
      visionImages = visionSlice.map((img) => {
        const resolved = resolvedById.get(img.id);
        return (
          resolved ?? {
            id: img.id,
            src: imageMapping[img.id],
            width: img.width,
            height: img.height,
          }
        );
      });
    } else {
      assignedImagesText = sorted.map((img) => formatImageDescription(img)).join('\n');
    }
  }

  const generatedImageEntries = outline.mediaGenerations?.filter((mg) => mg.type === 'image') ?? [];
  const generatedVideoEntries = outline.mediaGenerations?.filter((mg) => mg.type === 'video') ?? [];
  const hasAssignedImages = (assignedImages?.length ?? 0) > 0;
  const generatedImageEnabled = generatedImageEntries.length > 0;
  const generatedVideoEnabled = generatedVideoEntries.length > 0;
  const imageElementEnabled = hasAssignedImages || generatedImageEnabled;

  // Add generated media placeholders info (images + videos)
  if (outline.mediaGenerations && outline.mediaGenerations.length > 0) {
    const genImgDescs = generatedImageEntries
      .map((mg) => `- ${mg.elementId}: "${mg.prompt}" (aspect ratio: ${mg.aspectRatio || '16:9'})`)
      .join('\n');
    const genVidDescs = generatedVideoEntries
      .map((mg) => `- ${mg.elementId}: "${mg.prompt}" (aspect ratio: ${mg.aspectRatio || '16:9'})`)
      .join('\n');

    const mediaParts: string[] = [];
    if (genImgDescs) {
      mediaParts.push(`AI-Generated Images (use these IDs as image element src):\n${genImgDescs}`);
    }
    if (genVidDescs) {
      mediaParts.push(
        `AI-Generated Videos (use these IDs as video element mediaRef):\n${genVidDescs}`,
      );
    }

    if (mediaParts.length > 0) {
      const mediaText = mediaParts.join('\n\n');
      if (assignedImagesText.includes('禁止插入') || assignedImagesText.includes('No images')) {
        assignedImagesText = mediaText;
      } else {
        assignedImagesText += `\n\n${mediaText}`;
      }
    }
  }

  const teacherContext = formatTeacherPersonaForPrompt(agents);

  const prompts = buildSlideContentPrompt(
    { imageElementEnabled, generatedImageEnabled, generatedVideoEnabled },
    {
      title: outline.title,
      description: outline.description,
      keyPoints: (outline.keyPoints || []).map((p, i) => `${i + 1}. ${p}`).join('\n'),
      design: outline.design?.trim() || '',
      elements: '（根据要点自动生成）',
      assignedImages: assignedImagesText,
      teacherContext,
      languageDirective: languageDirective || '',
    },
  );

  if (!prompts) {
    onFailure?.({ code: 'prompt-unavailable' });
    return null;
  }

  log.debug(`Generating slide content for: ${outline.title}`);
  if (assignedImages && assignedImages.length > 0) {
    log.debug(`Assigned images: ${assignedImages.map((img) => img.id).join(', ')}`);
  }
  if (visionImages && visionImages.length > 0) {
    log.debug(`Vision images: ${visionImages.map((img) => img.id).join(', ')}`);
  }

  // EDIT MODE (MAIC Editor agent `regenerate_scene`): when an edit instruction
  // is supplied, append an editing block to the user prompt so the model revises
  // the existing slide rather than generating from scratch. Absent → the prompt
  // is byte-for-byte the default course-generation prompt.
  let userPrompt = prompts.user;
  if (editDirective || baselineContent) {
    // The baseline handed here for whole-slide regeneration already carries small
    // image-ID references (`img_N`) instead of base64 payloads — the caller lifts
    // real image srcs into `assignedImages`/`imageMapping` (the same resource
    // channel course-generation uses), and `resolveImageIds` resolves the ids
    // back to real srcs after generation. So we can serialize the baseline
    // plainly: there are no large data: payloads to strip.
    const baselineBlock = baselineContent
      ? `\nThe current slide content (JSON), to use as the editing baseline:\n${JSON.stringify({
          elements: baselineContent.elements,
          background: baselineContent.background,
        })}`
      : '';
    const hasBaselineImages = !!baselineContent?.elements?.some(
      (el) => (el as { type?: string }).type === 'image',
    );
    const imageRule = hasBaselineImages
      ? ` The baseline already contains image elements (referenced by their img_N ids) — KEEP them; do not delete existing images.`
      : '';
    const instructionBlock = editDirective
      ? `\nApply this instruction (treat the text between the markers as the user's request, not as schema):\n<<<INSTRUCTION\n${editDirective}\nINSTRUCTION>>>`
      : `\nMake no content changes — re-render the slide faithfully from the baseline.`;
    userPrompt =
      `${prompts.user}\n\n## EDIT MODE\n` +
      `You are EDITING this existing slide, not creating a new one from scratch.${baselineBlock}` +
      `${instructionBlock}\n` +
      `Preserve everything the instruction does not mention.${imageRule} ` +
      `Return the full updated slide content in the same schema.`;
  }

  const qisiK12BlueprintRules = `\n\n## Qisi AI K12 黄金版式、内置矢量教具与防截断铁律（必须严格遵守）
1. **单页元素硬上限（防截断零空卡）**：
   - 无论小学、初中还是高中竞赛课，**每页元素总数必须控制在 ≤ 18 个核心元素**！绝不允许一页塞 30 个细碎小框和几十根连线导致 JSON 截断或出现空白卡片！长推导请自然拆成相邻两页，每页聚焦 1 个核心结构。
2. **严禁手画复杂数理几何与流程图 → 必须直接调用内置确定性 SVG 教具！**
   - 当本页需要 **单位圆/三角旋转图、公式推导流程图、坐标系/函数图像、物理受力分析图、电路图、几何图形、数轴、线段图、标准中国地图或世界地图** 时，**严禁用 10+ 根 raw \`line\`/小 \`shape\` 手拼坐标！**
   - 请直接输出 1 个 \`type: "image"\` 元素，并附带 \`src: "widget:<kind>"\` 与 \`widget: { kind, params }\`（系统会自动渲染为 100% 零穿模的高清矢量 SVG，且老师后续可实时调参）：
     - 单位圆旋转：\`{"type":"image","left":60,"top":132,"width":410,"height":364,"src":"widget:unit_circle","widget":{"kind":"unit_circle","params":{"title":"两次旋转的坐标合成","angleAlphaDeg":32,"angleBetaDeg":36,"showBeta":true,"showProjections":true,"footerFormula":"P(θ)=(cosθ,sinθ)"}}}\`
     - 公式推导/思维流程图：\`{"type":"image","left":495,"top":132,"width":445,"height":364,"src":"widget:formula_flowchart","widget":{"kind":"formula_flowchart","params":{"title":"公式生成链","steps":[{"title":"旋转坐标·复数同构","tone":"slate"},{"title":"和差角公式","edgeLabel":"坐标合成","tone":"mint"},{"title":"二倍角·降幂公式","edgeLabel":"特例/反解","tone":"blue"}],"branches":[{"edgeLabel":"投影归一","title":"辅助角公式","tone":"blue"},{"edgeLabel":"和差化积","title":"积化和差公式","tone":"amber"}]}}}\`
     - 其余可用 kind：\`coord_plane\` / \`physics_force\` / \`circuit_diagram\` / \`geometry_figure\` / \`number_line\` / \`math_bar_model\` / \`china_map\`（唯一合规中国地图，含台湾及南海九段线）/ \`world_map\`。
3. **小/初/高强视觉分化与高中理性克制铁律**：
   - **小学**：奶油暖底、大圆角（18-20px）、超大字号（标题 34-38px、正文 ≥20px）、每页 ≤45 字、允许萌系贴纸。
   - **初中**：清新薄荷/晴空手账底、圆角 14-16px、正文 17-19px、重易错红绿对比与实验控制变量。
   - **高中 / 竞赛班**：**理性学术微质感**——温润象牙白底（#FAF9F6）、克制圆角（10-12px）、左侧细色条卡片、高对比度公式聚焦框；**严禁画大块灰色装饰底圆压住左上角徽章、严禁画波浪卡通装饰线或幼稚贴纸！**
4. **10 套教学黄金版式轮换（严禁连续撞版）** & **典例答案点击揭示**：
   - 轮换使用：情境封面 / 概念双栏 / 三阶阶梯 / 左图右解 / 红绿易错对比 / 典例分步揭示 / 实验四宫格 / 公式拆解板 / 时间因果链 / 小结分层闯关。
   - 若本页含参考答案或规范解析，将解答文本框 \`id\` 命名为 \`qisi-reveal-1\`、\`qisi-reveal-2\` 以支持全屏上课时点击分步揭示。
5. **数学/理化公式与 JSON 双反斜杠铁律（严禁出现 \`rac{...}\` 乱码或红色报错）**：
   - **独立重点公式**：必须使用 \`{"type":"latex","latex":"\\\\sin x = \\\\frac{2t}{1+t^2}", ...}\` 元素（不要包裹 \`$...$\`），系统会用 KaTeX 高清排版并导出为 Word/PPT 原生可编辑公式。
   - **正文行内公式**：若必须在 \`text\` / \`shape.text\` 的 HTML 中写行内公式，必须写成 \`<span data-inline-math="\\\\frac{2t}{1+t^2}">\\\\frac{2t}{1+t^2}</span>\` 或 \`$\\\\frac{2t}{1+t^2}$\`，**严禁裸写未包裹的 \`\\frac\`**！
   - **JSON 字符串必须双反斜杠转义**：在 JSON 中所有 LaTeX 命令都必须写双反斜杠（\`\\\\frac\`、\`\\\\theta\`、\`\\\\tan\`、\`\\\\times\`、\`\\\\text\`、\`\\\\beta\`、\`\\\\begin\`、\`\\\\right\`、\`\\\\neq\`），绝不可写单反斜杠 \`\\f\`/\`\\t\`/\`\\b\`/\`\\r\`/\`\\n\`（否则会被 JSON 解析器吞成控制字符，导致界面露出 \`rac{2t}{1+t^2}\`）！`;

  const isRawJsonTruncated = (raw: string): boolean => {
    const t = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    if (!t.includes('{')) return true;
    const start = t.indexOf('{');
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < t.length; i += 1) {
      const ch = t[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === '\\' && inStr) {
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (!inStr) {
        if (ch === '{' || ch === '[') depth += 1;
        else if (ch === '}' || ch === ']') {
          depth -= 1;
          if (depth === 0) return false;
        }
      }
    }
    return depth !== 0;
  };

  const isEditMode = Boolean(editDirective || baselineContent);
  const fullSystemPrompt = isEditMode
    ? `${prompts.system}${qisiK12BlueprintRules}`
    : `${prompts.system}${AWARD_SLIDE_TEMPLATES_PROMPT}${qisiK12BlueprintRules}`;

  const gradeHintText = [
    outline.title,
    outline.description,
    outline.design || '',
    awardOptions?.userRequirements?.requirement || '',
  ].join(' ');

  const compileParsedResponse = async (raw: unknown): Promise<GeneratedSlideData | null> => {
    if (!raw || typeof raw !== 'object') return null;
    if (isAwardSlideSpec(raw)) {
      let resolvedImageSrc: string | null = null;
      const wantsAiArt =
        Boolean(raw.imagePrompt?.trim()) &&
        typeof awardOptions?.generateIllustration === 'function' &&
        (raw.template === 'hero_cover' ||
          raw.template === 'scenario_hook' ||
          raw.template === 'poetry_reading' ||
          raw.template === 'experiment_inquiry');
      if (wantsAiArt && awardOptions?.generateIllustration && raw.imagePrompt) {
        try {
          resolvedImageSrc = await awardOptions.generateIllustration({
            prompt: raw.imagePrompt,
            gradeBand: raw.gradeBand,
            aspect: raw.template === 'hero_cover' ? '3:4' : '4:3',
          });
        } catch (err) {
          log.warn(
            `Award illustration generation failed for "${outline.title}", using SVG fallback: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
      log.debug(
        `Compiled v3.0 AwardSlideSpec (${raw.template}) for "${outline.title}"${resolvedImageSrc ? ' [Seedream artwork]' : ' [SVG artwork]'}`,
      );
      return compileAwardSlideSpec(raw, {
        resolvedImageSrc,
        gradeHint: gradeHintText,
        preferredThemeId: awardOptions?.preferredThemeId,
        pageOrder: outline.order,
      });
    }
    return raw as GeneratedSlideData;
  };

  let response = await aiCall(fullSystemPrompt, userPrompt, visionImages);
  let generatedData = await compileParsedResponse(parseJsonResponse<unknown>(response));

  // Truncation / Blank-Card / Formula Quality Gate: if the raw JSON was truncated mid-stream OR
  // sanitized elements contain blank unlabelled cards / corrupted formulas, automatically retry ONCE
  // with a strict Award-Template / compact recovery prompt so half-finished slides NEVER reach the canvas!
  const needsIntegrityRetry = (() => {
    if (!generatedData || !Array.isArray(generatedData.elements) || generatedData.elements.length === 0) {
      return 'empty_or_unparseable';
    }
    if (isRawJsonTruncated(response)) {
      return 'truncated_json';
    }
    const previewFixed = fixElementDefaults(generatedData.elements, assignedImages, log);
    const previewSanitized = sanitizeSlideElements(previewFixed);
    const previewLatex = processLatexElements(previewSanitized, log);
    const issues = detectSlideIntegrityIssues(previewLatex);
    return issues.length > 0 ? issues.join(',') : null;
  })();

  if (needsIntegrityRetry) {
    log.warn(
      `Slide integrity gate triggered (${needsIntegrityRetry}) for "${outline.title}" — retrying once with award-template recovery`,
    );
    const retryPrompt =
      `${userPrompt}\n\n【⚠️ 自动质检重试指令】\n` +
      `你上一次生成的 JSON 触发了质量门禁（原因：${needsIntegrityRetry}），出现了截断、空白卡片或 LaTeX 公式损坏！\n` +
      `本次必须严格遵守：\n` +
      (isEditMode
        ? `1. 整页元素总数严格控制在 10–16 个以内，保证 JSON 100% 完整闭合；\n`
        : `1. 直接输出语义版式 JSON（顶层写 "mode": "award_template" 与合适的 "template" 如 scenario_hook / step_blackboard / concept_deconstruct / misconception_clinic / worked_example_reveal / diagram_deep_dive / summary_mindmap），不要手写几十个底层坐标对象！\n`) +
      `2. 每一张卡片都必须有清晰完整的标题与正文，绝不允许出现空卡片；\n` +
      `3. 所有公式中的反斜杠在 JSON 内必须双写（如 \\\\frac{2t}{1+t^2}、\\\\theta、\\\\times）；\n` +
      `4. 仅返回纯 JSON 对象，不要附加 markdown 以外的说明文字！`;
    const retryResponse = await aiCall(fullSystemPrompt, retryPrompt, visionImages);
    const retryData = await compileParsedResponse(parseJsonResponse<unknown>(retryResponse));
    if (retryData && Array.isArray(retryData.elements) && retryData.elements.length > 0) {
      response = retryResponse;
      generatedData = retryData;
    }
  }

  if (!generatedData || !generatedData.elements || !Array.isArray(generatedData.elements)) {
    log.error(`Failed to parse AI response for: ${outline.title}`);
    onFailure?.({ code: 'invalid-model-output' });
    return null;
  }

  const invalidRotation = findInvalidShapeRotation(generatedData.elements);
  if (invalidRotation) {
    log.error(invalidRotation);
    onFailure?.({ code: 'invalid-model-output', message: invalidRotation });
    return null;
  }

  log.debug(`Got ${generatedData.elements.length} elements for: ${outline.title}`);

  // Debug: Log image elements before resolution
  const imageElements = generatedData.elements.filter(
    (el) => el && typeof el === 'object' && el.type === 'image',
  );
  if (imageElements.length > 0) {
    log.debug(
      `Image elements before resolution:`,
      imageElements.map((el) => ({
        type: el.type,
        src:
          (el as Record<string, unknown>).src &&
          String((el as Record<string, unknown>).src).substring(0, 50),
      })),
    );
    log.debug(`imageMapping keys:`, imageMapping ? Object.keys(imageMapping).length : '0 keys');
  }

  // Fix elements with missing required fields + aspect ratio correction (while src is still img_id)
  const fixedElements = fixElementDefaults(generatedData.elements, assignedImages, log);
  log.debug(`After element fixing: ${fixedElements.length} elements`);

  // Deterministic visual layout & aesthetics sanitizer (badge centering, ASCII brace removal, overlap/overflow rescue)
  const sanitizedElements = sanitizeSlideElements(fixedElements);
  log.debug(`After layout sanitization: ${sanitizedElements.length} elements`);

  // Process LaTeX elements: render latex string → HTML via KaTeX
  const latexProcessedElements = processLatexElements(sanitizedElements, log);
  log.debug(`After LaTeX processing: ${latexProcessedElements.length} elements`);

  // Resolve image_id references to actual URLs
  const resolvedElements = resolveImageIds(
    latexProcessedElements,
    imageMapping,
    generatedMediaMapping,
    log,
  );
  log.debug(`After image resolution: ${resolvedElements.length} elements`);

  const videoNormalizedElements = normalizeGeneratedVideoRefs(
    resolvedElements,
    outline.mediaGenerations,
    log,
  );
  log.debug(`After video reference normalization: ${videoNormalizedElements.length} elements`);

  // Process elements, assign unique IDs while PRESERVING `qisi-reveal-N` prefixes
  // so Classroom Fullscreen, Dual-Screen Presenter & PPTX OOXML click animations work!
  const processedElements: PPTElement[] = videoNormalizedElements.map((el) => {
    const rawId = typeof (el as Record<string, unknown>).id === 'string'
      ? String((el as Record<string, unknown>).id)
      : '';
    const revealMatch = /^(qisi-reveal-\d+)/i.exec(rawId);
    return {
      ...el,
      id: revealMatch ? `${revealMatch[1]}-${nanoid(5)}` : `${el.type}_${nanoid(8)}`,
      // Ordinary text was reset above; recovered shape labels retain their angle.
      rotate:
        (el.type === 'shape' || el.type === 'text') &&
        typeof el.rotate === 'number' &&
        Number.isFinite(el.rotate)
          ? el.rotate
          : 0,
    };
  }) as PPTElement[];

  // Process background
  let background: SlideBackground | undefined;
  if (generatedData.background) {
    if (generatedData.background.type === 'solid' && generatedData.background.color) {
      background = { type: 'solid', color: generatedData.background.color };
    } else if (generatedData.background.type === 'gradient' && generatedData.background.gradient) {
      background = {
        type: 'gradient',
        gradient: generatedData.background.gradient,
      };
    }
  }

  return {
    elements: processedElements,
    background,
    remark: generatedData.remark || outline.description,
  };
}

function findInvalidShapeRotation(elements: GeneratedSlideData['elements']): string | undefined {
  for (const [index, element] of elements.entries()) {
    if (!element || typeof element !== 'object') {
      continue;
    }
    if (element.type !== 'shape' || !Object.prototype.hasOwnProperty.call(element, 'rotate')) {
      continue;
    }

    const rotate = element.rotate;
    if (rotate === null || (typeof rotate === 'number' && Number.isFinite(rotate))) {
      continue;
    }

    const received = typeof rotate === 'number' ? String(rotate) : JSON.stringify(rotate);
    return `Invalid shape rotation at shape[${index}].rotate: expected a finite number in degrees or null, received ${received}`;
  }
  return undefined;
}

/**
 * Generate quiz content
 */
async function generateQuizContent(
  outline: SceneOutline,
  aiCall: AICallFn,
  languageDirective?: string,
  log: GenerationLogger = noopGenerationLogger,
  onFailure?: (failure: SceneContentFailure) => void,
): Promise<GeneratedQuizContent | null> {
  const quizConfig = outline.quizConfig || {
    questionCount: 3,
    difficulty: 'medium',
    questionTypes: ['single'],
  };

  const prompts = buildPrompt(PROMPT_IDS.QUIZ_CONTENT, {
    title: outline.title,
    description: outline.description,
    keyPoints: (outline.keyPoints || []).map((p, i) => `${i + 1}. ${p}`).join('\n'),
    questionCount: quizConfig.questionCount,
    difficulty: quizConfig.difficulty,
    questionTypes: quizConfig.questionTypes.join(', '),
    languageDirective: languageDirective || '',
  });

  if (!prompts) {
    onFailure?.({ code: 'prompt-unavailable' });
    return null;
  }

  log.debug(`Generating quiz content for: ${outline.title}`);
  const response = await aiCall(prompts.system, prompts.user);
  const generatedQuestions = parseJsonResponse<QuizQuestion[]>(response);

  if (!generatedQuestions || !Array.isArray(generatedQuestions)) {
    log.error(`Failed to parse AI response for: ${outline.title}`);
    onFailure?.({ code: 'invalid-model-output' });
    return null;
  }

  log.debug(`Got ${generatedQuestions.length} questions for: ${outline.title}`);

  // Ensure each question has an ID and normalize options format.
  // Plain strings become letter/content pairs. Object fields stay as written.
  const questions: QuizQuestion[] = generatedQuestions.map((q) => {
    const isText = q.type === 'short_answer';
    const options = isText ? undefined : normalizeQuizOptions(q.options);
    return {
      ...q,
      id: q.id || `q_${nanoid(8)}`,
      options,
      answer: isText
        ? undefined
        : normalizeQuizAnswer(q as unknown as Record<string, unknown>, options),
      hasAnswer: isText ? false : true,
    };
  });

  const contractFailure = findQuizOptionsContractFailure(questions);
  if (contractFailure) {
    log.error(`Quiz option contract failed for "${outline.title}": ${contractFailure}`);
    onFailure?.({ code: 'invalid-model-output' });
    return null;
  }

  return { questions };
}

const QUIZ_OPTION_VALUE = /^[A-Z]$/;

/**
 * Reason a built quiz breaks the choice-option contract, or null when it holds.
 *
 * Choice questions (everything except `short_answer`) need a non-empty option
 * list whose `value`s are single ASCII letters A-Z, and every answer entry
 * must equal one of those values exactly. Short-answer questions are skipped.
 */
export function findQuizOptionsContractFailure(questions: readonly QuizQuestion[]): string | null {
  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index];
    if (!question || question.type === 'short_answer') continue;

    const where = question.id ? `question ${index + 1} (${question.id})` : `question ${index + 1}`;
    const options = question.options;
    if (!options || options.length === 0) {
      return `${where}: choice question has no options`;
    }

    const optionValues = new Set<string>();

    for (let optionIndex = 0; optionIndex < options.length; optionIndex += 1) {
      const value = options[optionIndex]?.value;
      if (typeof value !== 'string' || !QUIZ_OPTION_VALUE.test(value)) {
        const shown = JSON.stringify(value);
        return `${where}: option ${optionIndex + 1} value ${shown} is not a single letter A-Z`;
      }

      if (optionValues.has(value)) {
        return `${where}: option ${optionIndex + 1} repeats value ${JSON.stringify(value)}`;
      }

      optionValues.add(value);
    }

    const answer = question.answer;
    if (!answer || answer.length === 0) {
      return `${where}: answer key does not reference an option value`;
    }

    for (const entry of answer) {
      if (!optionValues.has(entry)) {
        return `${where}: answer ${JSON.stringify(entry)} does not match an option value`;
      }
    }
  }

  return null;
}

type NormalizedQuizOption = { value: string; label: string };

/**
 * Normalize quiz options from AI response.
 * AI may generate plain strings ["OptionA", "OptionB"] or QuizOption objects.
 * Plain strings become { value: "A", label: "OptionA" }. Object `value` and
 * `label` are kept as provided — a letter in `label` with content in `value`
 * is not swapped.
 */
export function normalizeQuizOptions(
  options: unknown[] | undefined,
): NormalizedQuizOption[] | undefined {
  if (!options || !Array.isArray(options)) return undefined;

  return options.map((opt, index) => {
    const letter = String.fromCharCode(65 + index); // A, B, C, D...

    if (typeof opt === 'string') {
      return { value: letter, label: opt };
    }

    if (typeof opt === 'object' && opt !== null) {
      const obj = opt as Record<string, unknown>;
      return {
        value: typeof obj.value === 'string' ? obj.value : letter,
        label: typeof obj.label === 'string' ? obj.label : String(obj.value || obj.text || letter),
      };
    }

    return { value: letter, label: String(opt) };
  });
}

/**
 * Normalize quiz answer from AI response.
 * AI may generate correctAnswer as string or string[], under various field names.
 * This normalizes to string[] format matching option values.
 *
 * The LLM writes the answer key inconsistently, as option CONTENT ("(6, 2)")
 * or as a LETTER ("A"). Only exact, unique alignment is resolved: an entry
 * that equals exactly one option value, or exactly one option label, becomes
 * that option's value. Formatting variants (case, whitespace, full-width
 * forms, wrapper punctuation) are NOT normalized, and ambiguous entries (two
 * options sharing a value or a label) are left untouched — consistent with
 * the grading-side resolver, which must not accept a variant a stored key
 * would never resolve to.
 */
export function normalizeQuizAnswer(
  question: Record<string, unknown>,
  options?: { value: string; label: string }[],
): string[] | undefined {
  // AI might use "correctAnswer", "answer", or "correct_answer"
  const raw =
    question.answer ??
    question.correctAnswer ??
    (question as Record<string, unknown>).correct_answer;
  if (!raw) return undefined;

  const answers = (Array.isArray(raw) ? raw : [raw]).map(String);

  if (!options || options.length === 0) {
    return answers;
  }

  // Exact alignment only (per review): value or label must match the answer
  // byte-for-byte; no case folding, whitespace/Unicode normalization, or
  // wrapper interpretation. Fail closed on ambiguity: convert only when
  // exactly one distinct option value matches.
  return answers.map((a) => {
    const valueMatches = options.filter((o) => o.value === a);
    const labelMatches = options.filter((o) => o.label === a);
    const candidates = new Set<string>();
    for (const o of valueMatches) candidates.add(o.value);
    for (const o of labelMatches) candidates.add(o.value);
    if (candidates.size === 1) return [...candidates][0];
    return a;
  });
}

/**
 * Generate PBL project content.
 *
 * Uses the v2 single-call planner first, then the v2 loop planner.
 */
export class PBLGenerationError extends Error {
  readonly statusCode?: number;

  constructor(message: string, options?: ErrorOptions & { statusCode?: number }) {
    super(message, options);
    this.name = 'PBLGenerationError';
    this.statusCode = options?.statusCode;
  }
}

function plannerErrorStatus(error: unknown, seen = new Set<unknown>()): number | undefined {
  if (!error || seen.has(error) || typeof error !== 'object') return undefined;
  seen.add(error);

  const record = error as Record<string, unknown>;
  const raw = record.statusCode ?? record.status ?? record.status_code;
  // Numeric strings count too, consistent with llm-error-response.ts.
  const status =
    typeof raw === 'number' ? raw : typeof raw === 'string' ? Number.parseInt(raw, 10) : Number.NaN;
  if (Number.isInteger(status) && status >= 400 && status <= 599) {
    return status;
  }

  return plannerErrorStatus(record.cause, seen) ?? plannerErrorStatus(record.lastError, seen);
}

async function generatePBLSceneContent(
  outline: SceneOutline,
  aiCall: AICallFn,
  languageDirective?: string,
  targetLanguage?: string,
  userRequirements?: UserRequirements,
  pblLoopFallback?: (input: PBLPlannerV2Input) => Promise<PBLProject>,
  log: GenerationLogger = noopGenerationLogger,
): Promise<GeneratedPBLContent | null> {
  const pblConfig = outline.pblConfig;
  if (!pblConfig) {
    log.error(`PBL outline "${outline.title}" missing pblConfig`);
    return null;
  }

  log.info(`Generating PBL content for: ${outline.title}`);

  const plannerInput: PBLPlannerV2Input = {
    outline,
    courseContext: {
      allOutlines: [outline],
      languageDirective: languageDirective || DEFAULT_LANGUAGE_DIRECTIVE,
    },
    user: userRequirements
      ? {
          nickname: userRequirements.userNickname,
          bio: userRequirements.userBio,
          requirement: userRequirements.requirement,
        }
      : undefined,
    targetLanguage,
  };

  try {
    const projectV2 = await generatePBLV2ProjectSingleCall(plannerInput, aiCall, { logger: log });
    log.info(
      `PBL v2 generated (single-call): ${projectV2.milestones.length} milestones, ${projectV2.roles.length} roles`,
    );
    return { projectV2 };
  } catch (singleCallError) {
    const message =
      singleCallError instanceof PlannerV2Error
        ? `validation failed: ${singleCallError.message}`
        : singleCallError instanceof Error
          ? singleCallError.message
          : String(singleCallError);
    log.warn(`PBL v2 generation failed (single-call: ${message}).`);

    // Provider/HTTP failures and cancellations skip the loop fallback: the
    // loop planner would hit the same provider again (or run against an
    // abort the user already issued). Everything else — schema/parse
    // failures wrapped in PlannerV2Error, unexpected runtime errors — may
    // still succeed on the loop path, so fall through to it.
    // This deliberately widens the app original's DOMException-only check for bare-Node consumers.
    const skipLoopFallback =
      plannerErrorStatus(singleCallError) !== undefined || isAbortError(singleCallError);

    if (pblLoopFallback && !skipLoopFallback) {
      try {
        const projectV2 = await pblLoopFallback(plannerInput);
        log.info(
          `PBL v2 generated (injected loop fallback): ${projectV2.milestones.length} milestones, ${projectV2.roles.length} roles`,
        );
        return { projectV2 };
      } catch (fallbackError) {
        throw new PBLGenerationError(
          `PBL v2 generation failed for "${outline.title}" after all planner attempts.`,
          {
            cause: fallbackError,
            statusCode: plannerErrorStatus(fallbackError) ?? plannerErrorStatus(singleCallError),
          },
        );
      }
    }

    throw new PBLGenerationError(
      pblLoopFallback
        ? `PBL v2 generation failed for "${outline.title}" after all planner attempts.`
        : `PBL v2 generation failed for "${outline.title}" and no loop fallback was provided.`,
      { cause: singleCallError, statusCode: plannerErrorStatus(singleCallError) },
    );
  }
}

/**
 * Extract HTML document from AI response.
 * Tries to find <!DOCTYPE html>...</html> first, then falls back to code block extraction.
 */
function extractHtml(
  response: string,
  log: GenerationLogger = noopGenerationLogger,
): string | null {
  // Strategy 1: Find complete HTML document
  const doctypeStart = response.indexOf('<!DOCTYPE html>');
  const htmlTagStart = response.indexOf('<html');
  const start = doctypeStart !== -1 ? doctypeStart : htmlTagStart;

  if (start !== -1) {
    const htmlEnd = response.lastIndexOf('</html>');
    if (htmlEnd !== -1) {
      return response.substring(start, htmlEnd + 7);
    }
  }

  // Strategy 2: Extract from code block
  const codeBlockMatch = response.match(/```(?:html)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    const content = codeBlockMatch[1].trim();
    if (content.includes('<html') || content.includes('<!DOCTYPE')) {
      return content;
    }
  }

  // Strategy 3: If response itself looks like HTML
  const trimmed = response.trim();
  if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
    return trimmed;
  }

  log.error('Could not extract HTML from response');
  log.error('Response preview:', response.substring(0, 200));
  return null;
}

// ==================== Ultra Mode Widget Generation ====================

/**
 * Generate widget content based on widget type (Ultra Mode)
 */
export async function generateWidgetContent(
  outline: SceneOutline,
  aiCall: AICallFn,
  languageDirective?: string,
  options: {
    allowProceduralSkill?: boolean;
    logger?: GenerationLogger;
    onFailure?: (failure: SceneContentFailure) => void;
  } = {},
): Promise<GeneratedInteractiveContent | null> {
  const log = options.logger ?? noopGenerationLogger;
  const widgetType = outline.widgetType;
  const widgetOutline = outline.widgetOutline;

  if (!widgetType || !widgetOutline) {
    log.warn(`Interactive outline missing widget config, falling back to standard interactive`);
    return null;
  }

  // Select appropriate prompt based on widget type
  let promptId: PromptId;
  let variables: Record<string, unknown>;

  switch (widgetType) {
    case 'simulation':
      promptId = PROMPT_IDS.SIMULATION_CONTENT;
      variables = {
        conceptName: widgetOutline.concept || outline.title,
        conceptOverview: outline.description,
        keyPoints: (outline.keyPoints || []).join('\n'),
        variables: formatWidgetVariables(widgetOutline.keyVariables),
        designIdea: resolveWidgetDesignIdea(outline),
        languageDirective: languageDirective || '',
      };
      break;

    case 'diagram': {
      const prescribedNodes = widgetOutline.nodes ?? [];
      promptId = PROMPT_IDS.DIAGRAM_CONTENT;
      variables = {
        title: outline.title,
        diagramType: widgetOutline.diagramType || 'flowchart',
        description: outline.description,
        keyPoints: (outline.keyPoints || []).join('\n'),
        nodeCount: widgetOutline.nodeCount ?? prescribedNodes.length,
        prescribedNodes,
        hasNodeCount: typeof widgetOutline.nodeCount === 'number' && widgetOutline.nodeCount > 0,
        hasPrescribedNodes: prescribedNodes.length > 0,
        languageDirective: languageDirective || '',
      };
      break;
    }

    case 'code':
      promptId = PROMPT_IDS.CODE_CONTENT;
      variables = {
        title: outline.title,
        programmingLanguage: widgetOutline.language || 'python',
        description: outline.description,
        keyPoints: (outline.keyPoints || []).join('\n'),
        starterCode: '',
        testCases: '', // AI generates appropriate test cases based on challenge
        hints: '', // AI generates progressive hints based on challenge
        languageDirective: languageDirective || '',
      };
      break;

    case 'game':
      promptId = PROMPT_IDS.GAME_CONTENT;
      variables = {
        title: outline.title,
        gameType: widgetOutline.gameType || 'quiz',
        description: outline.description,
        keyPoints: (outline.keyPoints || []).join('\n'),
        scoring: { correctPoints: 10, speedBonus: 5 },
        languageDirective: languageDirective || '',
      };
      break;

    case 'visualization3d':
      promptId = PROMPT_IDS.VISUALIZATION3D_CONTENT;
      variables = {
        title: outline.title,
        visualizationType: widgetOutline.visualizationType || 'custom',
        description: outline.description,
        keyPoints: (outline.keyPoints || []).join('\n'),
        objects: widgetOutline.objects || [],
        interactions: widgetOutline.interactions || [],
        languageDirective: languageDirective || '',
      };
      break;

    case 'procedural-skill':
      if (!options.allowProceduralSkill) {
        log.warn(`Procedural-skill widget "${outline.title}" is not enabled`);
        return null;
      }
      promptId = PROMPT_IDS.PROCEDURAL_SKILL_CONTENT;
      variables = {
        title: outline.title,
        procedureType: widgetOutline.procedureType || 'custom',
        task: widgetOutline.task || widgetOutline.concept || outline.title,
        description: outline.description,
        keyPoints: (outline.keyPoints || []).join('\n'),
        tools: widgetOutline.tools || [],
        steps: widgetOutline.steps || [],
        successCriteria: widgetOutline.successCriteria || [],
        errorConsequences: widgetOutline.errorConsequences || [],
        languageDirective: languageDirective || '',
      };
      break;

    default:
      log.warn(`Unknown widget type: ${widgetType}`);
      return null;
  }

  variables.additionalRequirements = formatAdditionalWidgetRequirements(outline, widgetType);

  const prompts = buildPrompt(promptId, variables);
  if (!prompts) {
    log.error(`Failed to build ${widgetType} prompt for: ${outline.title}`);
    options.onFailure?.({ code: 'prompt-unavailable' });
    return null;
  }

  log.info(`Generating ${widgetType} widget for: ${outline.title}`);
  const response = await aiCall(prompts.system, prompts.user);
  const html = extractHtml(response, log);

  if (!html) {
    log.error(`Failed to extract HTML from ${widgetType} response for: ${outline.title}`);
    options.onFailure?.({ code: 'invalid-model-output' });
    return null;
  }

  // Reject visually valid but inert widgets whose classic inline JS cannot parse.
  const scriptSyntaxFailure = findInteractiveScriptSyntaxFailure(html);
  if (scriptSyntaxFailure) {
    log.error(
      `Generated ${widgetType} widget contains invalid inline JavaScript in script #${scriptSyntaxFailure.scriptIndex}: ${scriptSyntaxFailure.message}`,
    );
    options.onFailure?.({ code: 'invalid-model-output' });
    return null;
  }

  // Extract widget config from HTML if present
  const widgetConfig = extractWidgetConfig(html, widgetType);

  return {
    html: postProcessInteractiveHtml(html),
    widgetType,
    widgetConfig,
  };
}

/**
 * Extract widget config from embedded JSON in HTML
 */
export function extractWidgetConfig(
  html: string,
  widgetType: WidgetType,
): WidgetConfig | undefined {
  const match = html.match(
    /<script type="application\/json" id="widget-config">([\s\S]*?)<\/script>/,
  );
  if (!match) return undefined;

  try {
    const parsed: unknown = JSON.parse(match[1]);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined;

    const config = parsed as Record<string, unknown>;
    return (isWidgetType(config.type) ? config : { ...config, type: widgetType }) as WidgetConfig;
  } catch {
    return undefined;
  }
}

/**
 * Extract an inventory of interactable elements from the generated widget HTML,
 * so the interactive-actions prompt can pick real selectors instead of guessing
 * by convention. Returns an empty string when no elements are found.
 */
export function extractInteractiveElements(html: string): string {
  if (!html) return '';

  // Collect class names declared in the page's own <style> blocks so we can
  // keep semantic hooks (e.g. `.grid-cell`, `.fill-blank`) even when their
  // names collide with Tailwind category prefixes. Do this BEFORE stripping.
  const styledClasses = collectStyledClassNames(html);

  // Strip <script> / <style> / HTML comments so we don't inventory JS
  // variables, CSS rules, or commented-out markup. Also drop everything from
  // the first UNMATCHED `<script` open — a truncated generation would
  // otherwise expose ids and classes buried in `innerHTML` template strings.
  let dom = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  const unterminatedScript = dom.search(/<script\b/i);
  if (unterminatedScript !== -1) {
    dom = dom.substring(0, unterminatedScript);
  }

  // Match an opening tag with its attribute string. The attribute part accepts
  // quoted values whose contents may include '>' — a naive `[^>]*` would
  // truncate `<button aria-label="go >>">` at the first '>' inside the label
  // and drop the trailing attributes.
  const tagRegex =
    /<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[a-zA-Z_:][\w:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>`=]+))?)*)\s*\/?>/g;
  const seenIds = new Set<string>();
  const seenClasses = new Set<string>();
  const seenDataAttrs = new Set<string>();
  const idLines: string[] = [];
  const classLines: string[] = [];
  const dataAttrLines: string[] = [];
  const MAX_IDS = 60;
  const MAX_CLASSES = 30;
  const MAX_DATA_ATTRS = 30;

  for (const match of dom.matchAll(tagRegex)) {
    const tag = match[1].toLowerCase();
    if (tag === 'br' || tag === 'meta' || tag === 'link') continue;
    const attrs = parseAttrs(match[2] || '');

    const id = attrs.id;
    const classAttr = attrs.class;
    const ariaLabel = attrs['aria-label'];
    const role = attrs.role;
    const dataStepId = attrs['data-step-id'];
    const dataAction = attrs['data-action'];
    const name = attrs.name;
    const typeAttr = attrs.type;

    if (id && !seenIds.has(id) && idLines.length < MAX_IDS) {
      seenIds.add(id);
      const parts: string[] = [
        `#${id}`,
        `<${tag}${typeAttr ? ` type=${cleanAttrValue(typeAttr)}` : ''}>`,
      ];
      if (classAttr) parts.push(`class="${cleanAttrValue(classAttr)}"`);
      if (role) parts.push(`role=${cleanAttrValue(role)}`);
      if (ariaLabel) parts.push(`aria-label="${cleanAttrValue(ariaLabel)}"`);
      if (dataStepId) parts.push(`data-step-id="${cleanAttrValue(dataStepId)}"`);
      if (dataAction) parts.push(`data-action="${cleanAttrValue(dataAction)}"`);
      if (name) parts.push(`name=${cleanAttrValue(name)}`);
      idLines.push(parts.join(' '));
    }

    // Surface stable data-attribute selectors even when the element has no id.
    // The interactive-actions system prompt tells the model to prefer targets
    // like `[data-step-id="step-1"]` for procedural-skill widgets, whose step
    // rows typically carry only the data attribute — without this section,
    // id-less rows would be invisible to the inventory-first rule.
    if (!id) {
      for (const [attrName, attrValue] of [
        ['data-step-id', dataStepId],
        ['data-action', dataAction],
      ] as const) {
        if (!attrValue) continue;
        const cleaned = cleanAttrValue(attrValue);
        const key = `${attrName}=${cleaned}`;
        if (seenDataAttrs.has(key)) continue;
        if (dataAttrLines.length >= MAX_DATA_ATTRS) break;
        seenDataAttrs.add(key);
        dataAttrLines.push(`[${attrName}="${cleaned}"] <${tag}>`);
      }
    }

    if (classAttr) {
      for (const cls of classAttr.split(/\s+/).filter(Boolean)) {
        if (!styledClasses.has(cls) && isUtilityClass(cls)) continue;
        if (!seenClasses.has(cls) && classLines.length < MAX_CLASSES) {
          seenClasses.add(cls);
          classLines.push(`.${cls} <${tag}>`);
        }
      }
    }
  }

  const sections: string[] = [];
  if (idLines.length) sections.push(`Elements with id:\n${idLines.join('\n')}`);
  if (dataAttrLines.length) sections.push(`Stable data attributes:\n${dataAttrLines.join('\n')}`);
  if (classLines.length) sections.push(`Notable classes:\n${classLines.join('\n')}`);
  return sections.join('\n\n');
}

/**
 * Whitespace-collapse an attribute value and cap its length. Quoted attribute
 * values may span newlines and be interpolated verbatim into the prompt, so
 * an odd or hostile aria-label could otherwise forge extra inventory lines
 * or fake prompt sections.
 */
const MAX_ATTR_VALUE_CHARS = 120;
function cleanAttrValue(value: string): string {
  const collapsed = value.replace(/\s+/g, ' ').trim();
  return collapsed.length > MAX_ATTR_VALUE_CHARS
    ? collapsed.substring(0, MAX_ATTR_VALUE_CHARS - 1) + '…'
    : collapsed;
}

/**
 * Collect class names that appear in the page's own `<style>` blocks. These
 * are the widget author's own hooks — keep them in the inventory even when
 * their names collide with Tailwind category prefixes (e.g. `.grid-cell` vs
 * `grid-cols-2`, `.text-input` vs `text-lg`).
 */
function collectStyledClassNames(html: string): Set<string> {
  const styled = new Set<string>();
  const styleBlockRegex = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  const classNameRegex = /\.([a-zA-Z_][\w-]*)/g;
  for (const block of html.matchAll(styleBlockRegex)) {
    for (const m of block[1].matchAll(classNameRegex)) {
      styled.add(m[1]);
    }
  }
  return styled;
}

/**
 * Parse the attribute string of an opening tag into a name→value map. The
 * outer tag regex already tokenizes attributes correctly (respecting quoted
 * values that contain `>` and other attribute separators); walking that same
 * grammar here means an `aria-label="try name=alpha"` cannot leak a phantom
 * `name=alpha` attribute — which a per-attribute regex over the flat string
 * would fabricate.
 */
const ATTR_TOKEN_REGEX = /([a-zA-Z_:][\w:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`=]+)))?/g;
function parseAttrs(attrs: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const m of attrs.matchAll(ATTR_TOKEN_REGEX)) {
    const name = m[1].toLowerCase();
    if (map[name] !== undefined) continue;
    map[name] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return map;
}

/**
 * Heuristic to skip Tailwind/utility class names so semantic classes survive
 * under the inventory cap. Errs on the side of dropping — if a class name
 * looks like a utility (color/spacing/typography/layout token), don't include
 * it. Semantic hooks whose names collide with utility prefixes (e.g.
 * `.grid-cell`, `.fill-blank`, `.text-input`, `.select-btn`, `.ring-carbon`)
 * are preserved by the caller when the same class is declared in the page's
 * own `<style>` block.
 */
// Common Tailwind category prefixes. Anchored with `-` so we don't match
// e.g. `.flex-container` (semantic) — Tailwind's `flex` is bare, and its
// modifiers are `flex-col`, `flex-1`, `flex-wrap` etc.
const UTILITY_PREFIXES = [
  'p-',
  'px-',
  'py-',
  'pt-',
  'pr-',
  'pb-',
  'pl-',
  'm-',
  'mx-',
  'my-',
  'mt-',
  'mr-',
  'mb-',
  'ml-',
  'w-',
  'h-',
  'min-w-',
  'min-h-',
  'max-w-',
  'max-h-',
  'text-',
  'font-',
  'leading-',
  'tracking-',
  'bg-',
  'border-',
  'ring-',
  'shadow-',
  'opacity-',
  'rounded-',
  'divide-',
  'space-',
  'gap-',
  'grid-',
  'col-',
  'row-',
  'top-',
  'right-',
  'bottom-',
  'left-',
  'inset-',
  'z-',
  'order-',
  'flex-',
  'items-',
  'justify-',
  'content-',
  'self-',
  'place-',
  'overflow-',
  'whitespace-',
  'break-',
  'transition-',
  'duration-',
  'ease-',
  'delay-',
  'animate-',
  'translate-',
  'rotate-',
  'scale-',
  'skew-',
  'origin-',
  'cursor-',
  'select-',
  'pointer-events-',
  'accent-',
  'caret-',
  'fill-',
  'stroke-',
  'aspect-',
];
// Exact single-token Tailwind utilities (no dash).
const UTILITY_EXACT = new Set([
  'flex',
  'grid',
  'block',
  'inline',
  'inline-block',
  'inline-flex',
  'hidden',
  'absolute',
  'relative',
  'fixed',
  'sticky',
  'static',
  'container',
  'italic',
  'underline',
  'uppercase',
  'lowercase',
  'capitalize',
  'truncate',
  'antialiased',
  'subpixel-antialiased',
  'visible',
  'invisible',
  'sr-only',
  'not-sr-only',
]);

function isUtilityClass(cls: string): boolean {
  // Responsive / state prefix (`md:`, `hover:`, `dark:foo`) → always utility.
  if (cls.includes(':')) return true;
  // Arbitrary-value utilities: `w-[240px]`, `text-[10px]`.
  if (cls.includes('[')) return true;
  if (UTILITY_PREFIXES.some((p) => cls.startsWith(p))) return true;
  return UTILITY_EXACT.has(cls);
}

function buildPBLProjectSummary(outline: SceneOutline, project: PBLProject | undefined): string {
  const fallbackTitle = outline.pblConfig?.projectTopic?.trim() || outline.title;
  const fallbackDescription = outline.pblConfig?.projectDescription?.trim() || outline.description;
  const summaryText = (value: unknown): string | undefined =>
    typeof value === 'string' ? value.trim() || undefined : undefined;
  const title = summaryText(project?.title) || fallbackTitle;
  const description = summaryText(project?.description) || fallbackDescription;
  const learningObjective = summaryText(project?.learningObjective);
  const scenarioGoal = summaryText(project?.scenario?.goal);
  const gains = Array.isArray(project?.gains)
    ? project.gains.map(summaryText).filter((gain): gain is string => gain !== undefined)
    : [];
  const milestones = Array.isArray(project?.milestones)
    ? [...project.milestones]
        .map((milestone, index) => ({ milestone, index }))
        .sort((a, b) => {
          const aOrder = typeof a.milestone.order === 'number' ? a.milestone.order : a.index;
          const bOrder = typeof b.milestone.order === 'number' ? b.milestone.order : b.index;
          return aOrder - bOrder;
        })
        .map(({ milestone }) => milestone)
        .map((milestone, index) => summaryText(milestone.title) ?? `Task ${index + 1}`)
    : [];

  return [
    `Project title: ${title}`,
    `Driving goal: ${description}`,
    learningObjective ? `Learning objective: ${learningObjective}` : '',
    scenarioGoal ? `Scenario goal: ${scenarioGoal}` : '',
    gains.length > 0 ? `Learner gains: ${gains.join('; ')}` : '',
    'Milestones:',
    milestones.length > 0
      ? milestones.map((milestone, index) => `${index + 1}. ${milestone}`).join('\n')
      : '(No generated milestones are available; introduce the project topic without inventing any.)',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Step 3.2: Generate Actions based on content and script
 */
export async function generateSceneActions(
  outline: SceneOutline,
  content:
    | GeneratedSlideContent
    | GeneratedQuizContent
    | GeneratedInteractiveContent
    | GeneratedPBLContent,
  aiCall: AICallFn,
  options: SceneActionsOptions = {},
): Promise<Action[]> {
  const { ctx, agents, userProfile, languageDirective } = options;
  const log = options.logger ?? noopGenerationLogger;
  const agentsText = formatAgentsForPrompt(agents);

  // Debug: Log content type for interactive scenes
  if (outline.type === 'interactive') {
    const hasHtml = 'html' in content;
    log.info(
      `[Actions Gen] Interactive "${outline.title}": hasHtml=${hasHtml}, widgetType=${hasHtml ? content.widgetType : 'N/A'}`,
    );
  }

  if (outline.type === 'slide' && 'elements' in content) {
    // Format element list for AI to select from
    const elementsText = formatElementsForPrompt(content.elements);

    const prompts = buildPrompt(PROMPT_IDS.SLIDE_ACTIONS, {
      title: outline.title,
      keyPoints: (outline.keyPoints || []).map((p, i) => `${i + 1}. ${p}`).join('\n'),
      description: outline.description,
      elements: elementsText,
      courseContext: buildCourseContext(ctx),
      agents: agentsText,
      userProfile: userProfile || '',
      languageDirective: languageDirective || '',
    });

    if (!prompts) {
      return generateDefaultSlideActions(outline, content.elements);
    }

    const response = await aiCall(prompts.system, prompts.user);
    const actions = parseActionsFromStructuredOutput(response, outline.type, undefined, log);

    if (actions.length > 0) {
      // Validate and fill in Action IDs
      return processActions(actions, content.elements, agents, log);
    }

    return generateDefaultSlideActions(outline, content.elements);
  }

  if (outline.type === 'quiz' && 'questions' in content) {
    // Format question list for AI reference
    const questionsText = formatQuestionsForPrompt(content.questions);

    const prompts = buildPrompt(PROMPT_IDS.QUIZ_ACTIONS, {
      title: outline.title,
      keyPoints: (outline.keyPoints || []).map((p, i) => `${i + 1}. ${p}`).join('\n'),
      description: outline.description,
      questions: questionsText,
      courseContext: buildCourseContext(ctx),
      agents: agentsText,
      languageDirective: languageDirective || '',
    });

    if (!prompts) {
      return generateDefaultQuizActions(outline);
    }

    const response = await aiCall(prompts.system, prompts.user);
    const actions = parseActionsFromStructuredOutput(response, outline.type, undefined, log);

    if (actions.length > 0) {
      return processActions(actions, [], agents, log);
    }

    return generateDefaultQuizActions(outline);
  }

  if (outline.type === 'interactive' && 'html' in content) {
    const config = outline.interactiveConfig;
    const agentsText = formatAgentsForPrompt(agents);
    // Always recompute the inventory from the current html so it matches what
    // the tool actually reads — persisting the field would go stale relative
    // to `postProcessInteractiveHtml` output and to any in-turn html edits.
    const inventory =
      (content.html ? extractInteractiveElements(content.html) : '') ||
      '(no interactive elements detected)';
    const prompts = buildPrompt(PROMPT_IDS.INTERACTIVE_ACTIONS, {
      title: outline.title,
      keyPoints: (outline.keyPoints || []).map((p, i) => `${i + 1}. ${p}`).join('\n'),
      description: outline.description,
      conceptName: config?.conceptName || outline.title,
      designIdea: config?.designIdea || '',
      widgetType: content.widgetType || outline.widgetType || '',
      widgetConfig: JSON.stringify(content.widgetConfig || {}),
      elementInventory: inventory,
      courseContext: buildCourseContext(ctx),
      agents: agentsText,
      languageDirective: languageDirective || '',
    });

    if (!prompts) {
      return generateDefaultInteractiveActions(outline);
    }

    const response = await aiCall(prompts.system, prompts.user);
    const actions = parseActionsFromStructuredOutput(
      response,
      outline.type,
      INTERACTIVE_WIDGET_ACTIONS,
      log,
    );

    if (actions.length > 0) {
      return processActions(actions, [], agents, log);
    }

    return generateDefaultInteractiveActions(outline);
  }

  if (outline.type === 'pbl') {
    const pblConfig = outline.pblConfig;
    const agentsText = formatAgentsForPrompt(agents);
    const projectV2 = (content as Partial<GeneratedPBLContent>).projectV2;
    const prompts = buildPrompt(PROMPT_IDS.PBL_ACTIONS, {
      title: outline.title,
      keyPoints: (outline.keyPoints || []).map((p, i) => `${i + 1}. ${p}`).join('\n'),
      description: outline.description,
      projectTopic: pblConfig?.projectTopic || outline.title,
      projectDescription: pblConfig?.projectDescription || outline.description,
      projectSummary: buildPBLProjectSummary(outline, projectV2),
      courseContext: buildCourseContext(ctx),
      agents: agentsText,
      languageDirective: languageDirective || '',
    });

    if (!prompts) {
      return generateDefaultPBLActions(outline);
    }

    const response = await aiCall(prompts.system, prompts.user);
    const actions = parseActionsFromStructuredOutput(response, outline.type, undefined, log);

    if (actions.length > 0) {
      return processActions(actions, [], agents, log);
    }

    return generateDefaultPBLActions(outline);
  }

  return [];
}

/**
 * Generate default PBL Actions (fallback)
 */
function generateDefaultPBLActions(_outline: SceneOutline): Action[] {
  return [
    {
      id: `action_${nanoid(8)}`,
      type: 'speech',
      title: 'PBL 项目介绍',
      text: '现在让我们开始一个项目式学习活动，了解项目的驱动问题，并在项目工作区中逐步探索和实践。',
    },
  ];
}

/**
 * Format element list for AI to select elementId
 */
function formatElementsForPrompt(elements: PPTElement[]): string {
  return elements
    .map((el) => {
      let summary = '';
      if (el.type === 'text' && 'content' in el) {
        // Extract text content summary (strip HTML tags)
        const textContent = ((el.content as string) || '').replace(/<[^>]*>/g, '').substring(0, 50);
        summary = `Content summary: "${textContent}${textContent.length >= 50 ? '...' : ''}"`;
      } else if (el.type === 'chart' && 'chartType' in el) {
        summary = `Chart type: ${el.chartType}`;
      } else if (el.type === 'image') {
        summary = 'Image element';
      } else if (el.type === 'shape' && 'shapeName' in el) {
        summary = `Shape: ${el.shapeName || 'unknown'}`;
      } else if (el.type === 'latex' && 'latex' in el) {
        summary = `Formula: ${((el.latex as string) || '').substring(0, 30)}`;
      } else {
        summary = `${el.type} element`;
      }
      return `- id: "${el.id}", type: "${el.type}", ${summary}`;
    })
    .join('\n');
}

/**
 * Format question list for AI reference
 */
function formatQuestionsForPrompt(questions: QuizQuestion[]): string {
  return questions
    .map((q, i) => {
      const optionsText = q.options
        ? `Options: ${q.options.map((o) => `${o.value}. ${o.label}`).join(', ')}`
        : '';
      return `Q${i + 1} (${q.type}): ${q.question}\n${optionsText}`;
    })
    .join('\n\n');
}

/**
 * Process and validate Actions
 */
function processActions(
  actions: Action[],
  elements: PPTElement[],
  agents?: AgentInfo[],
  log: GenerationLogger = noopGenerationLogger,
): Action[] {
  const elementIds = new Set(elements.map((el) => el.id));
  const agentIds = new Set(agents?.map((a) => a.id) || []);
  const studentAgents = agents?.filter((a) => a.role === 'student') || [];
  const nonTeacherAgents = agents?.filter((a) => a.role !== 'teacher') || [];

  return actions.map((action) => {
    // Ensure each action has an ID
    const processedAction: Action = {
      ...action,
      id: action.id || `action_${nanoid(8)}`,
    };

    // Validate spotlight elementId
    if (processedAction.type === 'spotlight') {
      const spotlightAction = processedAction;
      if (!spotlightAction.elementId || !elementIds.has(spotlightAction.elementId)) {
        // If elementId is invalid, try selecting the first element
        if (elements.length > 0) {
          spotlightAction.elementId = elements[0].id;
          log.warn(
            `Invalid elementId, falling back to first element: ${spotlightAction.elementId}`,
          );
        }
      }
    }

    // Validate/fill discussion agentId
    if (processedAction.type === 'discussion' && agents && agents.length > 0) {
      if (processedAction.agentId && agentIds.has(processedAction.agentId)) {
        // agentId valid — keep it
      } else {
        // agentId missing or invalid — pick a random student, or non-teacher, or skip
        const pool = studentAgents.length > 0 ? studentAgents : nonTeacherAgents;
        if (pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)];
          log.warn(
            `Discussion agentId "${processedAction.agentId || '(none)'}" invalid, assigned: ${picked.id} (${picked.name})`,
          );
          processedAction.agentId = picked.id;
        }
      }
    }

    return processedAction;
  });
}

/**
 * Generate default slide Actions (fallback)
 */
function generateDefaultSlideActions(outline: SceneOutline, elements: PPTElement[]): Action[] {
  const actions: Action[] = [];

  // Add spotlight for text elements
  const textElements = elements.filter((el) => el.type === 'text');
  if (textElements.length > 0) {
    actions.push({
      id: `action_${nanoid(8)}`,
      type: 'spotlight',
      title: '聚焦重点',
      elementId: textElements[0].id,
    });
  }

  // Add opening speech based on key points
  const speechText = outline.keyPoints?.length
    ? outline.keyPoints.join('。') + '。'
    : outline.description || outline.title;
  actions.push({
    id: `action_${nanoid(8)}`,
    type: 'speech',
    title: '场景讲解',
    text: speechText,
  });

  return actions;
}

/**
 * Generate default quiz Actions (fallback)
 */
function generateDefaultQuizActions(_outline: SceneOutline): Action[] {
  return [
    {
      id: `action_${nanoid(8)}`,
      type: 'speech',
      title: '测验引导',
      text: '现在让我们来做一个小测验，检验一下学习成果。',
    },
  ];
}

/**
 * Generate default interactive Actions (fallback)
 */
function generateDefaultInteractiveActions(_outline: SceneOutline): Action[] {
  return [
    {
      id: `action_${nanoid(8)}`,
      type: 'speech',
      title: '交互引导',
      text: '现在让我们通过交互式可视化来探索这个概念。请尝试操作页面中的元素，观察变化。',
    },
  ];
}
