/**
 * Explicit browser-safe API. Do not re-export the root barrel here: it also
 * exposes Node-only prompt loaders and generation orchestration.
 */
export {
  isAbortError,
  isRetryableGenerationError,
  withGenerationRetry,
} from './generation-retry.js';
export type { GenerationRetryEvent, GenerationRetryOptions } from './generation-retry.js';
export { changeOutlineType } from './outline-type.js';
export { parseJsonResponse } from './json-repair.js';
export {
  cleanStandaloneLatex,
  deepRepairLatexInObject,
  escapeLatexInJsonStrings,
  hasUnrenderedRawLatexInHtml,
  normalizeProseInlineMathHtml,
  repairCorruptedLatex,
} from './latex-sanitizer.js';
export * from './pbl/operations/kernel/engagement.js';
export * from './pbl/operations/kernel/proficiency.js';
export * from './pbl/operations/kernel/progress.js';
export * from './pbl/operations/kernel/runtime-events.js';
export * from './pbl/operations/kernel/task-completion.js';

export { postProcessInteractiveHtml } from './interactive-post-processor.js';
export {
  rewriteInteractiveLibraries,
  mapInteractiveLibraryUrl,
} from './interactive-library-mapper.js';
export {
  INTERACTIVE_LIBRARIES,
  INTERACTIVE_ASSET_PATH,
  interactiveAssetBaseUrl,
  interactiveLibraryUrl,
} from './interactive-libraries.js';
export {
  SLIDE_VISUAL_THEMES,
  SLIDE_VISUAL_THEME_LIST,
  STICKER_CATALOG,
  buildRoundedRectGeometry,
  isPlainSharpRectanglePath,
  isValidStickerId,
  resolveStickerReference,
  resolveThemeForGrade,
  restyleSlideWithTheme,
} from './slide-visual-themes.js';
export type {
  SlideVisualTheme,
  SlideVisualThemeId,
  SlideVisualThemePreference,
  StickerEntry,
} from './slide-visual-themes.js';
export {
  QISI_WIDGET_CATALOG,
  decodeQisiWidgetAlt,
  encodeQisiWidgetAlt,
  renderQisiWidgetDataUrl,
  renderQisiWidgetSvg,
  resolveQisiWidgetSpec,
} from './qisi-svg-widgets.js';
export type {
  ChinaMapParams,
  CircuitDiagramParams,
  CoordPlaneParams,
  FormulaFlowchartNode,
  FormulaFlowchartParams,
  GeometryFigureParams,
  MapPin,
  MathBarModelParams,
  NumberLineParams,
  PhysicsForceParams,
  QisiWidgetCatalogItem,
  QisiWidgetConfig,
  QisiWidgetKind,
  UnitCircleParams,
  WorldMapParams,
} from './qisi-svg-widgets.js';
export {
  pickSceneIllustrationId,
  renderSceneIllustrationDataUrl,
  renderSceneIllustrationSvg,
} from './qisi-scene-illustrations.js';
export type { SceneIllustrationId } from './qisi-scene-illustrations.js';
export {
  compileAwardSlideSpec,
  isAwardSlideSpec,
} from './k12-award-slide-compiler.js';
export type {
  AwardSlideSpec,
  AwardTemplateId,
  CompileAwardSlideOptions,
  GradeBand,
} from './k12-award-slide-compiler.js';
