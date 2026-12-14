/**
 * Qisi AI Shared Deterministic Vector Subject Widgets (2 Compliant Maps + 8 STEM & Logic SVG Diagrams).
 *
 * Shared between:
 *  - Server-side `scene-generator.ts` (resolves `src: "widget:<kind>"` or `widget: { kind, params }` automatically!)
 *  - Client-side `SubjectAssetDrawer.tsx` (1-click insert & live parameter tweaking!)
 *  - PPTX & HD PDF export (razor-sharp UTF-8 Base64 SVG data URLs)
 */

import {
  renderChinaMapSvg,
  renderWorldMapSvg,
  type ChinaMapParams,
  type WorldMapParams,
} from './vector-map-paths.js';

export type { ChinaMapParams, WorldMapParams, MapPin } from './vector-map-paths.js';

export type QisiWidgetKind =
  | 'world_map'
  | 'china_map'
  | 'unit_circle'
  | 'formula_flowchart'
  | 'number_line'
  | 'coord_plane'
  | 'physics_force'
  | 'circuit_diagram'
  | 'geometry_figure'
  | 'math_bar_model';

export interface UnitCircleParams {
  readonly title: string;
  readonly angleAlphaDeg: number;
  readonly angleBetaDeg: number;
  readonly showBeta: boolean;
  readonly showProjections: boolean;
  readonly footerFormula: string;
}

export interface FormulaFlowchartNode {
  readonly title: string;
  readonly subtitle?: string;
  readonly edgeLabel?: string;
  readonly tone?: 'blue' | 'mint' | 'amber' | 'slate';
}

export interface FormulaFlowchartParams {
  readonly title: string;
  readonly steps: readonly FormulaFlowchartNode[];
  readonly branches?: readonly {
    readonly edgeLabel: string;
    readonly title: string;
    readonly tone?: 'blue' | 'amber';
  }[];
}

export interface NumberLineParams {
  readonly title: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly markedPoints: readonly { value: number; label: string; filled: boolean }[];
  readonly intervalStart: number | null;
  readonly intervalEnd: number | null;
  readonly intervalStartClosed: boolean;
  readonly intervalEndClosed: boolean;
}

export interface CoordPlaneParams {
  readonly title: string;
  readonly fnType: 'linear' | 'quadratic' | 'inverse' | 'sine';
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly xRange: number;
  readonly yRange: number;
  readonly showGrid: boolean;
  readonly showKeyPoints: boolean;
}

export interface PhysicsForceParams {
  readonly title: string;
  readonly mode: 'flat' | 'incline';
  readonly angleDeg: number;
  readonly massLabel: string;
  readonly showGravity: boolean;
  readonly showNormal: boolean;
  readonly showFriction: boolean;
  readonly showApplied: boolean;
  readonly showDecomposition: boolean;
}

export interface CircuitDiagramParams {
  readonly title: string;
  readonly topology: 'series' | 'parallel';
  readonly switchClosed: boolean;
  readonly componentType: 'resistor' | 'bulb';
  readonly label1: string;
  readonly label2: string;
  readonly showAmmeter: boolean;
  readonly showVoltmeter: boolean;
  readonly showCurrentArrows: boolean;
}

export interface GeometryFigureParams {
  readonly title: string;
  readonly shape: 'right_triangle' | 'isosceles_triangle' | 'circle_chord' | 'trapezoid';
  readonly sideA: string;
  readonly sideB: string;
  readonly sideC: string;
  readonly angleLabel: string;
  readonly showAltitude: boolean;
}

export interface MathBarModelParams {
  readonly title: string;
  readonly rows: readonly {
    label: string;
    value: number;
    unit: string;
    color: string;
    isUnknown?: boolean;
  }[];
  readonly totalLabel: string;
  readonly showTotalBrace: boolean;
}

export type QisiWidgetConfig =
  | { readonly kind: 'world_map'; readonly params: WorldMapParams }
  | { readonly kind: 'china_map'; readonly params: ChinaMapParams }
  | { readonly kind: 'unit_circle'; readonly params: UnitCircleParams }
  | { readonly kind: 'formula_flowchart'; readonly params: FormulaFlowchartParams }
  | { readonly kind: 'number_line'; readonly params: NumberLineParams }
  | { readonly kind: 'coord_plane'; readonly params: CoordPlaneParams }
  | { readonly kind: 'physics_force'; readonly params: PhysicsForceParams }
  | { readonly kind: 'circuit_diagram'; readonly params: CircuitDiagramParams }
  | { readonly kind: 'geometry_figure'; readonly params: GeometryFigureParams }
  | { readonly kind: 'math_bar_model'; readonly params: MathBarModelParams };

export interface QisiWidgetCatalogItem {
  readonly kind: QisiWidgetKind;
  readonly category: '地理地图' | '数学教具' | '物理教具' | '思维导图';
  readonly name: string;
  readonly badge: string;
  readonly description: string;
  readonly defaultWidth: number;
  readonly defaultHeight: number;
  readonly defaultConfig: QisiWidgetConfig;
}

const WIDGET_ALT_PREFIX = 'qisi-widget:';

export function encodeQisiWidgetAlt(config: QisiWidgetConfig): string {
  return `${WIDGET_ALT_PREFIX}${JSON.stringify(config)}`;
}

export function decodeQisiWidgetAlt(alt?: string | null): QisiWidgetConfig | null {
  if (!alt || !alt.startsWith(WIDGET_ALT_PREFIX)) return null;
  try {
    const parsed = JSON.parse(alt.slice(WIDGET_ALT_PREFIX.length)) as QisiWidgetConfig;
    if (parsed && typeof parsed === 'object' && 'kind' in parsed && 'params' in parsed) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function esc(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function utf8ToBase64(str: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'utf-8').toString('base64');
  }
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return globalThis.btoa(bin);
}

// ────────────────────── NEW 1. UNIT CIRCLE & TRIG ROTATION ──────────────────────

function renderUnitCircleSvg(p: UnitCircleParams): string {
  const W = 540;
  const H = 480;
  const cx = 270;
  const cy = 228;
  const r = 136;

  const alphaDeg = Number.isFinite(p.angleAlphaDeg) ? p.angleAlphaDeg : 32;
  const betaDeg = Number.isFinite(p.angleBetaDeg) ? p.angleBetaDeg : 34;
  const aRad = (alphaDeg * Math.PI) / 180;
  const abRad = ((alphaDeg + (p.showBeta ? betaDeg : 0)) * Math.PI) / 180;

  const ax = cx + r * Math.cos(aRad);
  const ay = cy - r * Math.sin(aRad);
  const bx = cx + r * Math.cos(abRad);
  const by = cy - r * Math.sin(abRad);

  const arc = (rArc: number, startRad: number, endRad: number, color: string) => {
    const x1 = cx + rArc * Math.cos(startRad);
    const y1 = cy - rArc * Math.sin(startRad);
    const x2 = cx + rArc * Math.cos(endRad);
    const y2 = cy - rArc * Math.sin(endRad);
    const large = Math.abs(endRad - startRad) > Math.PI ? 1 : 0;
    const sweep = endRad >= startRad ? 0 : 1;
    return `<path d="M ${x1.toFixed(1)},${y1.toFixed(1)} A ${rArc},${rArc} 0 ${large},${sweep} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="none" stroke="${color}" stroke-width="2.4"/>`;
  };

  const alphaLabelX = cx + 62 * Math.cos(aRad / 2);
  const alphaLabelY = cy - 62 * Math.sin(aRad / 2);
  const betaMidRad = aRad + (abRad - aRad) / 2;
  const betaLabelX = cx + 76 * Math.cos(betaMidRad);
  const betaLabelY = cy - 76 * Math.sin(betaMidRad);

  const projections = p.showProjections
    ? `<g stroke-dasharray="5,4" stroke-width="1.6" opacity="0.8">
        <line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${cy}" stroke="#3D6B8E"/>
        <line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${cx}" y2="${by.toFixed(1)}" stroke="#3D6B8E"/>
        <text x="${bx.toFixed(1)}" y="${cy + 18}" text-anchor="middle" font-size="12" font-weight="600" fill="#3D6B8E" font-family="serif">cos</text>
        <text x="${cx - 22}" y="${(by + 4).toFixed(1)}" text-anchor="end" font-size="12" font-weight="600" fill="#3D6B8E" font-family="serif">sin</text>
      </g>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect x="0" y="0" width="${W}" height="${H}" rx="16" fill="#FFFFFF" stroke="#DCE5EE" stroke-width="2"/>
  <text x="${cx}" y="38" text-anchor="middle" font-size="18.5" font-weight="700" fill="#222B35" font-family="'Noto Sans SC', sans-serif">${esc(p.title || '单位圆与两次旋转的坐标合成')}</text>

  <!-- Subtle Quadrant Fill -->
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="#F4F8FC" stroke="#3D6B8E" stroke-width="2.4"/>

  <!-- X & Y Axes (strictly bounded inside card!) -->
  <line x1="${cx - r - 34}" y1="${cy}" x2="${cx + r + 38}" y2="${cy}" stroke="#64748B" stroke-width="1.8"/>
  <polygon points="${cx + r + 44},${cy} ${cx + r + 34},${cy - 4.5} ${cx + r + 34},${cy + 4.5}" fill="#64748B"/>
  <text x="${cx + r + 36}" y="${cy + 18}" font-size="14" font-style="italic" font-weight="700" fill="#475569" font-family="serif">x</text>

  <line x1="${cx}" y1="${cy + r + 26}" x2="${cx}" y2="${cy - r - 28}" stroke="#64748B" stroke-width="1.8"/>
  <polygon points="${cx},${cy - r - 34} ${cx - 4.5},${cy - r - 24} ${cx + 4.5},${cy - r - 24}" fill="#64748B"/>
  <text x="${cx + 12}" y="${cy - r - 22}" font-size="14" font-style="italic" font-weight="700" fill="#475569" font-family="serif">y</text>

  <!-- Unit ticks -->
  <text x="${cx + r + 8}" y="${cy - 6}" font-size="12" fill="#64748B" font-family="serif">1</text>
  <text x="${cx - 14}" y="${cy + 16}" font-size="12" font-weight="700" fill="#475569" font-family="serif">O</text>

  ${projections}

  <!-- Vector alpha -->
  <line x1="${cx}" y1="${cy}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="#4B8A72" stroke-width="2.6" stroke-dasharray="6,4"/>
  <circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="5" fill="#4B8A72" stroke="#FFFFFF" stroke-width="1.6"/>
  ${arc(44, 0, aRad, '#4B8A72')}
  <text x="${alphaLabelX.toFixed(1)}" y="${(alphaLabelY + 4).toFixed(1)}" text-anchor="middle" font-size="15" font-weight="700" fill="#2F6F58" font-family="serif">α</text>

  ${
    p.showBeta
      ? `<g>
          <line x1="${cx}" y1="${cy}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#B5844A" stroke-width="3"/>
          <circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="6" fill="#B5844A" stroke="#FFFFFF" stroke-width="2"/>
          ${arc(58, aRad, abRad, '#B5844A')}
          <text x="${betaLabelX.toFixed(1)}" y="${(betaLabelY + 4).toFixed(1)}" text-anchor="middle" font-size="15" font-weight="700" fill="#9A6B32" font-family="serif">β</text>
          <text x="${(bx + 12).toFixed(1)}" y="${(by - 8).toFixed(1)}" font-size="13.5" font-weight="700" fill="#8C5B23" font-family="serif">P(α+β)</text>
        </g>`
      : `<text x="${(ax + 12).toFixed(1)}" y="${(ay - 8).toFixed(1)}" font-size="13.5" font-weight="700" fill="#2F6F58" font-family="serif">P(α)</text>`
  }
  <circle cx="${cx}" cy="${cy}" r="4.5" fill="#222B35"/>

  <!-- Footer Formula Pill -->
  <rect x="44" y="408" width="${W - 88}" height="46" rx="12" fill="#F7F3EC" stroke="#E6DAC6" stroke-width="1.5"/>
  <text x="${cx}" y="437" text-anchor="middle" font-size="15.5" font-weight="700" fill="#3B3228" font-family="'Noto Sans SC', serif">${esc(p.footerFormula || 'P(θ) = (cos θ, sin θ) · 旋转合成即和差角公式')}</text>
</svg>`;
}

// ────────────────────── NEW 2. STRUCTURED FORMULA / LOGIC FLOWCHART ──────────────────────

const FLOW_TONES: Record<string, { bg: string; border: string; text: string }> = {
  blue: { bg: '#EEF5FC', border: '#9CC0E2', text: '#214A70' },
  mint: { bg: '#EDF8F3', border: '#96D3BA', text: '#1E5B46' },
  amber: { bg: '#FDF6EC', border: '#E4C293', text: '#7A4F1C' },
  slate: { bg: '#F3F5F8', border: '#CBD5E1', text: '#243447' },
};

function renderFormulaFlowchartSvg(p: FormulaFlowchartParams): string {
  const steps = (p.steps && p.steps.length > 0 ? p.steps : []).slice(0, 5);
  const branches = (p.branches ?? []).slice(0, 2);
  const W = 560;
  const nodeW = 420;
  const nodeX = (W - nodeW) / 2;
  const nodeH = 54;
  const gapY = 44;
  const startY = 66;
  const branchSpace = branches.length > 0 ? 112 : 16;
  const H = Math.max(240, startY + steps.length * nodeH + Math.max(0, steps.length - 1) * gapY + branchSpace + 24);

  const stepMarkup: string[] = [];
  for (let i = 0; i < steps.length; i += 1) {
    const st = steps[i];
    const y = startY + i * (nodeH + gapY);
    const tone = FLOW_TONES[st.tone || (i === 0 ? 'slate' : i % 2 === 1 ? 'mint' : 'blue')];
    stepMarkup.push(`<g>
      <rect x="${nodeX}" y="${y}" width="${nodeW}" height="${nodeH}" rx="12" fill="${tone.bg}" stroke="${tone.border}" stroke-width="1.8"/>
      <text x="${W / 2}" y="${st.subtitle ? y + 24 : y + 33}" text-anchor="middle" font-size="16" font-weight="700" fill="${tone.text}" font-family="'Noto Sans SC', sans-serif">${esc(st.title)}</text>
      ${st.subtitle ? `<text x="${W / 2}" y="${y + 44}" text-anchor="middle" font-size="12.5" fill="#5B6B7C" font-family="'Noto Sans SC', sans-serif">${esc(st.subtitle)}</text>` : ''}
    </g>`);

    if (i < steps.length - 1) {
      const y1 = y + nodeH;
      const y2 = y1 + gapY;
      const edgeText = steps[i + 1].edgeLabel || st.edgeLabel || '';
      stepMarkup.push(`<g>
        <line x1="${W / 2}" y1="${y1 + 2}" x2="${W / 2}" y2="${y2 - 8}" stroke="#94A3B8" stroke-width="2.2"/>
        <polygon points="${W / 2},${y2 - 2} ${W / 2 - 5},${y2 - 11} ${W / 2 + 5},${y2 - 11}" fill="#94A3B8"/>
        ${
          edgeText
            ? `<rect x="${W / 2 + 12}" y="${y1 + 9}" width="${Math.max(78, edgeText.length * 13 + 22)}" height="24" rx="12" fill="#FFF8EE" stroke="#E4C293" stroke-width="1.2"/>
               <text x="${W / 2 + 12 + Math.max(78, edgeText.length * 13 + 22) / 2}" y="${y1 + 25}" text-anchor="middle" font-size="12" font-weight="600" fill="#8C5B23" font-family="'Noto Sans SC', sans-serif">${esc(edgeText)}</text>`
            : ''
        }
      </g>`);
    }
  }

  let branchMarkup = '';
  if (branches.length > 0 && steps.length > 0) {
    const lastY = startY + (steps.length - 1) * (nodeH + gapY) + nodeH;
    const bY = lastY + 54;
    const bw = branches.length === 1 ? 300 : 218;
    const positions = branches.length === 1 ? [(W - bw) / 2] : [48, W - 48 - bw];

    branchMarkup = branches
      .map((br, idx) => {
        const bx = positions[idx];
        const bcx = bx + bw / 2;
        const srcX = branches.length === 1 ? W / 2 : idx === 0 ? W / 2 - 55 : W / 2 + 55;
        const tone = FLOW_TONES[br.tone || (idx === 0 ? 'blue' : 'amber')];
        const labelW = Math.max(66, (br.edgeLabel || '').length * 12.5 + 18);
        const midX = (srcX + bcx) / 2;
        const midY = (lastY + bY) / 2;
        return `<g>
          <path d="M ${srcX},${lastY + 2} Q ${srcX},${midY} ${bcx},${bY - 8}" fill="none" stroke="#94A3B8" stroke-width="2.2"/>
          <polygon points="${bcx},${bY - 2} ${bcx - 5},${bY - 11} ${bcx + 5},${bY - 11}" fill="#94A3B8"/>
          ${
            br.edgeLabel
              ? `<rect x="${(midX - labelW / 2).toFixed(1)}" y="${(midY - 12).toFixed(1)}" width="${labelW}" height="22" rx="11" fill="#FFFFFF" stroke="${tone.border}" stroke-width="1.2"/>
                 <text x="${midX.toFixed(1)}" y="${(midY + 3).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="${tone.text}" font-family="'Noto Sans SC', sans-serif">${esc(br.edgeLabel)}</text>`
              : ''
          }
          <rect x="${bx}" y="${bY}" width="${bw}" height="48" rx="12" fill="${tone.bg}" stroke="${tone.border}" stroke-width="1.8"/>
          <text x="${bcx}" y="${bY + 30}" text-anchor="middle" font-size="15.5" font-weight="700" fill="${tone.text}" font-family="'Noto Sans SC', sans-serif">${esc(br.title)}</text>
        </g>`;
      })
      .join('');
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect x="0" y="0" width="${W}" height="${H}" rx="16" fill="#FFFFFF" stroke="#DCE5EE" stroke-width="2"/>
  <text x="${W / 2}" y="40" text-anchor="middle" font-size="19" font-weight="700" fill="#222B35" font-family="'Noto Sans SC', sans-serif">${esc(p.title || '核心公式生成链')}</text>
  ${stepMarkup.join('')}
  ${branchMarkup}
</svg>`;
}

// ────────────────────── 3. NUMBER LINE ──────────────────────

function renderNumberLineSvg(p: NumberLineParams): string {
  const W = 760;
  const H = 260;
  const x0 = 64;
  const x1 = 696;
  const axisY = 152;
  const min = Number.isFinite(p.min) ? p.min : -5;
  const max = Number.isFinite(p.max) && p.max > min ? p.max : min + 10;
  const step = Math.max(0.5, Number.isFinite(p.step) ? p.step : 1);
  const toX = (v: number) => x0 + ((v - min) / (max - min)) * (x1 - x0);

  const ticks: string[] = [];
  for (let v = min; v <= max + 1e-6; v += step) {
    const rounded = Math.round(v * 100) / 100;
    const x = toX(rounded);
    const isZero = Math.abs(rounded) < 1e-6;
    ticks.push(
      `<line x1="${x.toFixed(1)}" y1="${axisY - (isZero ? 10 : 7)}" x2="${x.toFixed(1)}" y2="${axisY + (isZero ? 10 : 7)}" stroke="${isZero ? '#0E7490' : '#475569'}" stroke-width="${isZero ? 2.4 : 1.6}"/>`,
    );
    ticks.push(
      `<text x="${x.toFixed(1)}" y="${axisY + 30}" text-anchor="middle" font-size="14" font-weight="${isZero ? '700' : '500'}" fill="${isZero ? '#0E7490' : '#334155'}" font-family="'Noto Sans SC', sans-serif">${rounded}</text>`,
    );
  }

  let intervalMarkup = '';
  if (p.intervalStart !== null || p.intervalEnd !== null) {
    const sVal = p.intervalStart !== null ? Math.max(min, Math.min(max, p.intervalStart)) : min;
    const eVal = p.intervalEnd !== null ? Math.max(min, Math.min(max, p.intervalEnd)) : max;
    const sx = toX(sVal);
    const ex = toX(eVal);
    const topY = axisY - 46;
    intervalMarkup += `<rect x="${Math.min(sx, ex)}" y="${topY}" width="${Math.abs(ex - sx)}" height="${axisY - topY}" fill="#0E7490" fill-opacity="0.14"/>`;
    intervalMarkup += `<line x1="${sx}" y1="${topY}" x2="${ex}" y2="${topY}" stroke="#0E7490" stroke-width="3"/>`;
    if (p.intervalStart !== null) {
      intervalMarkup += `<line x1="${sx}" y1="${topY}" x2="${sx}" y2="${axisY}" stroke="#0E7490" stroke-width="2" stroke-dasharray="${p.intervalStartClosed ? '' : '4,3'}"/>`;
      intervalMarkup += `<circle cx="${sx}" cy="${axisY}" r="6.5" fill="${p.intervalStartClosed ? '#0E7490' : '#FFFFFF'}" stroke="#0E7490" stroke-width="2.5"/>`;
    }
    if (p.intervalEnd !== null) {
      intervalMarkup += `<line x1="${ex}" y1="${topY}" x2="${ex}" y2="${axisY}" stroke="#0E7490" stroke-width="2" stroke-dasharray="${p.intervalEndClosed ? '' : '4,3'}"/>`;
      intervalMarkup += `<circle cx="${ex}" cy="${axisY}" r="6.5" fill="${p.intervalEndClosed ? '#0E7490' : '#FFFFFF'}" stroke="#0E7490" stroke-width="2.5"/>`;
    }
    const labelStr = `${p.intervalStart !== null ? (p.intervalStartClosed ? '[' : '(') + p.intervalStart : '(-∞'}, ${p.intervalEnd !== null ? p.intervalEnd + (p.intervalEndClosed ? ']' : ')') : '+∞)'}`;
    intervalMarkup += `<text x="${(sx + ex) / 2}" y="${topY - 10}" text-anchor="middle" font-size="14" font-weight="700" fill="#0E7490" font-family="'Noto Sans SC', sans-serif">解集 ${esc(labelStr)}</text>`;
  }

  const ptsMarkup = (p.markedPoints ?? [])
    .filter((pt) => pt.value >= min && pt.value <= max)
    .map((pt) => {
      const x = toX(pt.value);
      return `<g>
        <circle cx="${x.toFixed(1)}" cy="${axisY}" r="6.5" fill="${pt.filled ? '#E76F51' : '#FFFFFF'}" stroke="#E76F51" stroke-width="2.5"/>
        <text x="${x.toFixed(1)}" y="${axisY - 18}" text-anchor="middle" font-size="14" font-weight="700" fill="#C84B31" font-family="'Noto Sans SC', sans-serif">${esc(pt.label)}</text>
      </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect x="0" y="0" width="${W}" height="${H}" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <text x="28" y="38" font-size="18" font-weight="700" fill="#1E293B" font-family="'Noto Sans SC', sans-serif">${esc(p.title || '数轴与不等式解集')}</text>
  ${intervalMarkup}
  <line x1="${x0 - 24}" y1="${axisY}" x2="${x1 + 26}" y2="${axisY}" stroke="#334155" stroke-width="2.6"/>
  <polygon points="${x1 + 34},${axisY} ${x1 + 20},${axisY - 7} ${x1 + 20},${axisY + 7}" fill="#334155"/>
  <text x="${x1 + 28}" y="${axisY + 26}" font-size="14" font-style="italic" font-weight="700" fill="#334155" font-family="serif">x</text>
  ${ticks.join('')}
  ${ptsMarkup}
</svg>`;
}

// ────────────────────── 4. COORDINATE PLANE & FUNCTIONS ──────────────────────

function renderCoordPlaneSvg(p: CoordPlaneParams): string {
  const W = 680;
  const H = 500;
  const cx = 340;
  const cy = 266;
  const halfW = 270;
  const halfH = 190;
  const xR = Math.max(2, Math.min(20, p.xRange || 6));
  const yR = Math.max(2, Math.min(20, p.yRange || 6));
  const toX = (x: number) => cx + (x / xR) * halfW;
  const toY = (y: number) => cy - (y / yR) * halfH;

  const gridLines: string[] = [];
  if (p.showGrid) {
    const xStep = xR > 10 ? 2 : 1;
    const yStep = yR > 10 ? 2 : 1;
    for (let x = -xR; x <= xR; x += xStep) {
      const px = toX(x);
      gridLines.push(`<line x1="${px.toFixed(1)}" y1="${cy - halfH}" x2="${px.toFixed(1)}" y2="${cy + halfH}" stroke="#E2E8F0" stroke-width="1"/>`);
      if (x !== 0) {
        gridLines.push(`<text x="${px.toFixed(1)}" y="${cy + 18}" text-anchor="middle" font-size="11.5" fill="#64748B" font-family="sans-serif">${x}</text>`);
      }
    }
    for (let y = -yR; y <= yR; y += yStep) {
      const py = toY(y);
      gridLines.push(`<line x1="${cx - halfW}" y1="${py.toFixed(1)}" x2="${cx + halfW}" y2="${py.toFixed(1)}" stroke="#E2E8F0" stroke-width="1"/>`);
      if (y !== 0) {
        gridLines.push(`<text x="${cx - 10}" y="${py + 4}" text-anchor="end" font-size="11.5" fill="#64748B" font-family="sans-serif">${y}</text>`);
      }
    }
  }

  const evalFn = (x: number): number | null => {
    if (p.fnType === 'linear') return p.a * x + p.b;
    if (p.fnType === 'quadratic') return p.a * x * x + p.b * x + p.c;
    if (p.fnType === 'inverse') return Math.abs(x) < 0.08 ? null : p.a / x + p.b;
    return p.a * Math.sin((p.b || 1) * x) + p.c;
  };

  const segments: string[] = [];
  let currentPts: string[] = [];
  const samples = 240;
  for (let i = 0; i <= samples; i += 1) {
    const x = -xR + (2 * xR * i) / samples;
    const y = evalFn(x);
    if (y === null || !Number.isFinite(y) || y < -yR * 1.15 || y > yR * 1.15) {
      if (currentPts.length > 1) segments.push(`M${currentPts.join(' L')}`);
      currentPts = [];
    } else {
      currentPts.push(`${toX(x).toFixed(1)},${toY(y).toFixed(1)}`);
    }
  }
  if (currentPts.length > 1) segments.push(`M${currentPts.join(' L')}`);

  const formulaText =
    p.fnType === 'linear'
      ? `y = ${p.a}x ${p.b >= 0 ? '+ ' + p.b : '- ' + Math.abs(p.b)}`
      : p.fnType === 'quadratic'
        ? `y = ${p.a}x² ${p.b >= 0 ? '+ ' + p.b : '- ' + Math.abs(p.b)}x ${p.c >= 0 ? '+ ' + p.c : '- ' + Math.abs(p.c)}`
        : p.fnType === 'inverse'
          ? `y = ${p.a}/x${p.b !== 0 ? (p.b > 0 ? ` + ${p.b}` : ` - ${Math.abs(p.b)}`) : ''}`
          : `y = ${p.a}·sin(${p.b}x)${p.c !== 0 ? (p.c > 0 ? ` + ${p.c}` : ` - ${Math.abs(p.c)}`) : ''}`;

  const keyPts: string[] = [];
  if (p.showKeyPoints) {
    if (p.fnType === 'quadratic' && Math.abs(p.a) > 1e-6) {
      const vx = -p.b / (2 * p.a);
      const vy = evalFn(vx);
      if (vy !== null && Math.abs(vx) <= xR && Math.abs(vy) <= yR) {
        const px = toX(vx);
        const py = toY(vy);
        keyPts.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5.5" fill="#E76F51" stroke="#FFFFFF" stroke-width="2"/>`);
        keyPts.push(`<text x="${px + 8}" y="${py - 8}" font-size="12" font-weight="700" fill="#C84B31" font-family="sans-serif">顶点(${vx.toFixed(1)}, ${vy.toFixed(1)})</text>`);
      }
    } else if (p.fnType === 'linear' && Math.abs(p.b) <= yR) {
      const px = toX(0);
      const py = toY(p.b);
      keyPts.push(`<circle cx="${px}" cy="${py.toFixed(1)}" r="5" fill="#E76F51" stroke="#FFFFFF" stroke-width="2"/>`);
      keyPts.push(`<text x="${px + 8}" y="${py - 6}" font-size="12" font-weight="700" fill="#C84B31" font-family="sans-serif">(0, ${p.b})</text>`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs><clipPath id="cp-clip"><rect x="${cx - halfW}" y="${cy - halfH}" width="${halfW * 2}" height="${halfH * 2}"/></clipPath></defs>
  <rect x="0" y="0" width="${W}" height="${H}" rx="16" fill="#FFFFFF" stroke="#DCE6EE" stroke-width="2"/>
  <text x="28" y="38" font-size="18" font-weight="700" fill="#1E293B" font-family="'Noto Sans SC', sans-serif">${esc(p.title || '平面直角坐标系与函数图像')}</text>
  <rect x="${W - 220}" y="16" width="194" height="32" rx="16" fill="#ECFEFF" stroke="#A5F3FC" stroke-width="1.2"/>
  <text x="${W - 123}" y="37" text-anchor="middle" font-size="14" font-weight="700" fill="#0E7490" font-family="sans-serif">${esc(formulaText)}</text>
  ${gridLines.join('')}
  <line x1="${cx - halfW - 14}" y1="${cy}" x2="${cx + halfW + 18}" y2="${cy}" stroke="#334155" stroke-width="2"/>
  <polygon points="${cx + halfW + 24},${cy} ${cx + halfW + 13},${cy - 5} ${cx + halfW + 13},${cy + 5}" fill="#334155"/>
  <text x="${cx + halfW + 18}" y="${cy + 20}" font-size="14" font-style="italic" font-weight="700" fill="#334155" font-family="serif">x</text>
  <line x1="${cx}" y1="${cy + halfH + 12}" x2="${cx}" y2="${cy - halfH - 18}" stroke="#334155" stroke-width="2"/>
  <polygon points="${cx},${cy - halfH - 24} ${cx - 5},${cy - halfH - 13} ${cx + 5},${cy - halfH - 13}" fill="#334155"/>
  <text x="${cx + 12}" y="${cy - halfH - 12}" font-size="14" font-style="italic" font-weight="700" fill="#334155" font-family="serif">y</text>
  <text x="${cx - 14}" y="${cy + 16}" font-size="12" font-weight="700" fill="#334155" font-family="serif">O</text>
  <g clip-path="url(#cp-clip)">
    ${segments.map((d) => `<path d="${d}" fill="none" stroke="#0E7490" stroke-width="3" stroke-linecap="round"/>`).join('')}
    ${keyPts.join('')}
  </g>
</svg>`;
}

// ────────────────────── 5. PHYSICS FORCE ANALYSIS ──────────────────────

function renderPhysicsForceSvg(p: PhysicsForceParams): string {
  const W = 680;
  const H = 460;
  const thetaDeg = p.mode === 'incline' ? Math.max(10, Math.min(55, p.angleDeg || 30)) : 0;
  const rad = (thetaDeg * Math.PI) / 180;
  const groundY = 385;

  const arrow = (x1: number, y1: number, x2: number, y2: number, color: string, label: string, dashed = false) => {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const hl = 11;
    const ax1 = x2 - hl * Math.cos(ang - 0.42);
    const ay1 = y2 - hl * Math.sin(ang - 0.42);
    const ax2 = x2 - hl * Math.cos(ang + 0.42);
    const ay2 = y2 - hl * Math.sin(ang + 0.42);
    const lx = x2 + 16 * Math.cos(ang);
    const ly = y2 + 16 * Math.sin(ang);
    return `<g>
      <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${dashed ? 2 : 3}" ${dashed ? 'stroke-dasharray="6,4"' : ''}/>
      <polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${ax1.toFixed(1)},${ay1.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}" fill="${color}"/>
      <text x="${lx.toFixed(1)}" y="${(ly + 5).toFixed(1)}" text-anchor="middle" font-size="16" font-weight="700" fill="${color}" font-family="'Noto Sans SC', serif">${esc(label)}</text>
    </g>`;
  };

  let surfaceMarkup = '';
  let bx = 340;
  let by = groundY - 36;

  if (p.mode === 'incline') {
    const leftX = 110;
    const baseLen = 460;
    const rightX = leftX + baseLen;
    const rise = Math.min(240, baseLen * Math.tan(rad));
    const topY = groundY - rise;
    surfaceMarkup = `
      <polygon points="${leftX},${groundY} ${rightX},${groundY} ${rightX},${topY.toFixed(1)}" fill="#F1F5F9" stroke="#475569" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M ${leftX + 54},${groundY} A 54,54 0 0,0 ${(leftX + 54 * Math.cos(rad)).toFixed(1)},${(groundY - 54 * Math.sin(rad)).toFixed(1)}" fill="none" stroke="#0E7490" stroke-width="2"/>
      <text x="${leftX + 74}" y="${groundY - 12}" font-size="15" font-weight="700" fill="#0E7490" font-family="serif">θ = ${thetaDeg}°</text>
    `;
    const midDist = baseLen * 0.52;
    const slopeX = leftX + midDist;
    const slopeY = groundY - midDist * Math.tan(rad);
    bx = slopeX - 34 * Math.sin(rad);
    by = slopeY - 34 * Math.cos(rad);
  } else {
    surfaceMarkup = `
      <line x1="80" y1="${groundY}" x2="600" y2="${groundY}" stroke="#475569" stroke-width="3"/>
      ${Array.from({ length: 17 }, (_, i) => `<line x1="${95 + i * 30}" y1="${groundY}" x2="${83 + i * 30}" y2="${groundY + 14}" stroke="#94A3B8" stroke-width="1.5"/>`).join('')}
    `;
  }

  const blockMarkup = `<g transform="translate(${bx.toFixed(1)}, ${by.toFixed(1)}) rotate(${-thetaDeg})">
    <rect x="-46" y="-32" width="92" height="64" rx="8" fill="#FEF3C7" stroke="#D97706" stroke-width="2.4"/>
    <text x="0" y="6" text-anchor="middle" font-size="18" font-weight="700" fill="#92400E" font-family="serif">${esc(p.massLabel || 'm')}</text>
  </g>
  <circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="4.5" fill="#1E293B"/>`;

  const vectors: string[] = [];
  const gLen = 115;
  if (p.showGravity) vectors.push(arrow(bx, by, bx, by + gLen, '#DC2626', 'G = mg'));
  if (p.showNormal) {
    const nLen = gLen * Math.cos(rad);
    vectors.push(arrow(bx, by, bx - nLen * Math.sin(rad), by - nLen * Math.cos(rad), '#2563EB', 'N'));
  }
  if (p.showFriction) {
    const fLen = 86;
    vectors.push(
      p.mode === 'incline'
        ? arrow(bx, by, bx + fLen * Math.cos(rad), by - fLen * Math.sin(rad), '#059669', 'f')
        : arrow(bx, by, bx - fLen, by, '#059669', 'f'),
    );
  }
  if (p.showApplied) {
    const aLen = 104;
    vectors.push(
      p.mode === 'incline'
        ? arrow(bx, by, bx + aLen * Math.cos(rad), by - aLen * Math.sin(rad) - 18, '#7C3AED', 'F')
        : arrow(bx, by, bx + aLen, by, '#7C3AED', 'F'),
    );
  }
  if (p.mode === 'incline' && p.showDecomposition && p.showGravity) {
    const gx = gLen * Math.sin(rad);
    const gy = gLen * Math.cos(rad);
    const downX = bx - gx * Math.cos(rad);
    const downY = by + gx * Math.sin(rad);
    const perpX = bx + gy * Math.sin(rad);
    const perpY = by + gy * Math.cos(rad);
    vectors.push(arrow(bx, by, downX, downY, '#EA580C', 'mg sinθ', true));
    vectors.push(arrow(bx, by, perpX, perpY, '#EA580C', 'mg cosθ', true));
    vectors.push(`<line x1="${downX.toFixed(1)}" y1="${downY.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${(by + gLen).toFixed(1)}" stroke="#EA580C" stroke-width="1.2" stroke-dasharray="4,4" opacity="0.65"/>`);
    vectors.push(`<line x1="${perpX.toFixed(1)}" y1="${perpY.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${(by + gLen).toFixed(1)}" stroke="#EA580C" stroke-width="1.2" stroke-dasharray="4,4" opacity="0.65"/>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect x="0" y="0" width="${W}" height="${H}" rx="16" fill="#FFFFFF" stroke="#DCE6EE" stroke-width="2"/>
  <text x="28" y="38" font-size="18" font-weight="700" fill="#1E293B" font-family="'Noto Sans SC', sans-serif">${esc(p.title || '物理受力分析示意图')}</text>
  ${surfaceMarkup}
  ${blockMarkup}
  ${vectors.join('')}
</svg>`;
}

// ────────────────────── 6. BASIC CIRCUIT DIAGRAM ──────────────────────

function renderCircuitDiagramSvg(p: CircuitDiagramParams): string {
  const W = 720;
  const H = 440;
  const stroke = '#1E293B';

  const drawLoad = (cx: number, cy: number, label: string) => {
    if (p.componentType === 'bulb') {
      return `<g>
        <circle cx="${cx}" cy="${cy}" r="22" fill="#FFFBEB" stroke="${stroke}" stroke-width="2.4"/>
        <line x1="${cx - 15}" y1="${cy - 15}" x2="${cx + 15}" y2="${cy + 15}" stroke="${stroke}" stroke-width="2"/>
        <line x1="${cx + 15}" y1="${cy - 15}" x2="${cx - 15}" y2="${cy + 15}" stroke="${stroke}" stroke-width="2"/>
        <text x="${cx}" y="${cy - 30}" text-anchor="middle" font-size="15" font-weight="700" fill="#0F172A" font-family="serif">${esc(label)}</text>
      </g>`;
    }
    return `<g>
      <rect x="${cx - 34}" y="${cy - 14}" width="68" height="28" rx="3" fill="#F8FAFC" stroke="${stroke}" stroke-width="2.4"/>
      <text x="${cx}" y="${cy - 22}" text-anchor="middle" font-size="15" font-weight="700" fill="#0F172A" font-family="serif">${esc(label)}</text>
    </g>`;
  };

  const battery = `<g>
    <rect x="242" y="330" width="36" height="50" fill="#FFFFFF"/>
    <line x1="250" y1="332" x2="250" y2="378" stroke="${stroke}" stroke-width="2.4"/>
    <line x1="268" y1="342" x2="268" y2="368" stroke="${stroke}" stroke-width="5"/>
    <text x="238" y="334" font-size="15" font-weight="700" fill="#DC2626">+</text>
    <text x="275" y="336" font-size="15" font-weight="700" fill="#2563EB">−</text>
    <text x="259" y="400" text-anchor="middle" font-size="13.5" font-weight="600" fill="#475569" font-family="'Noto Sans SC', sans-serif">电源 U</text>
  </g>`;

  const sw = `<g>
    <rect x="424" y="336" width="62" height="36" fill="#FFFFFF"/>
    <circle cx="430" cy="355" r="4" fill="${stroke}"/>
    <circle cx="480" cy="355" r="4" fill="${stroke}"/>
    ${p.switchClosed ? `<line x1="430" y1="355" x2="480" y2="355" stroke="#059669" stroke-width="3"/>` : `<line x1="430" y1="355" x2="474" y2="332" stroke="#DC2626" stroke-width="3"/>`}
    <text x="455" y="395" text-anchor="middle" font-size="13.5" font-weight="700" fill="${p.switchClosed ? '#059669' : '#DC2626'}" font-family="'Noto Sans SC', sans-serif">开关 S（${p.switchClosed ? '闭合' : '断开'}）</text>
  </g>`;

  const ammeter = p.showAmmeter
    ? `<g><circle cx="110" cy="240" r="20" fill="#EFF6FF" stroke="#2563EB" stroke-width="2.4"/><text x="110" y="246" text-anchor="middle" font-size="17" font-weight="700" fill="#1D4ED8" font-family="serif">A</text></g>`
    : '';

  const body =
    p.topology === 'series'
      ? `<rect x="110" y="130" width="500" height="225" fill="none" stroke="${stroke}" stroke-width="2.4"/>
         ${drawLoad(255, 130, p.label1 || 'R₁')}
         ${drawLoad(465, 130, p.label2 || 'R₂')}
         ${p.showVoltmeter ? `<g><polyline points="200,130 200,210 310,210 310,130" fill="none" stroke="#7C3AED" stroke-width="2"/><circle cx="255" cy="210" r="19" fill="#F5F3FF" stroke="#7C3AED" stroke-width="2.4"/><text x="255" y="216" text-anchor="middle" font-size="16" font-weight="700" fill="#6D28D9" font-family="serif">V</text></g>` : ''}`
      : `<rect x="110" y="110" width="500" height="245" fill="none" stroke="${stroke}" stroke-width="2.4"/>
         <line x1="185" y1="215" x2="535" y2="215" stroke="${stroke}" stroke-width="2.4"/>
         <line x1="185" y1="110" x2="185" y2="215" stroke="${stroke}" stroke-width="2.4"/>
         <line x1="535" y1="110" x2="535" y2="215" stroke="${stroke}" stroke-width="2.4"/>
         <circle cx="185" cy="110" r="4" fill="${stroke}"/>
         <circle cx="535" cy="110" r="4" fill="${stroke}"/>
         ${drawLoad(360, 110, p.label1 || 'R₁')}
         ${drawLoad(360, 215, p.label2 || 'R₂')}
         ${p.showVoltmeter ? `<g><polyline points="270,215 270,285 450,285 450,215" fill="none" stroke="#7C3AED" stroke-width="2"/><circle cx="360" cy="285" r="19" fill="#F5F3FF" stroke="#7C3AED" stroke-width="2.4"/><text x="360" y="291" text-anchor="middle" font-size="16" font-weight="700" fill="#6D28D9" font-family="serif">V</text></g>` : ''}`;

  const currentArrows =
    p.showCurrentArrows && p.switchClosed
      ? `<g fill="#E05A47">
          <polygon points="110,165 104,179 116,179"/><text x="88" y="176" font-size="14" font-style="italic" font-weight="700">I</text>
          <polygon points="610,255 604,241 616,241"/><text x="624" y="252" font-size="14" font-style="italic" font-weight="700">I</text>
        </g>`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect x="0" y="0" width="${W}" height="${H}" rx="16" fill="#FFFFFF" stroke="#DCE6EE" stroke-width="2"/>
  <text x="28" y="38" font-size="18" font-weight="700" fill="#1E293B" font-family="'Noto Sans SC', sans-serif">${esc(p.title || (p.topology === 'series' ? '串联电路标准图' : '并联电路标准图'))}</text>
  ${body}${battery}${sw}${ammeter}${currentArrows}
</svg>`;
}

// ────────────────────── 7. GEOMETRY FIGURE ──────────────────────

function renderGeometryFigureSvg(p: GeometryFigureParams): string {
  const W = 640;
  const H = 440;
  let content = '';
  if (p.shape === 'right_triangle') {
    content = `
      <polygon points="150,350 490,350 150,110" fill="#ECFEFF" stroke="#0E7490" stroke-width="3" stroke-linejoin="round"/>
      <polyline points="150,326 174,326 174,350" fill="none" stroke="#0E7490" stroke-width="2.2"/>
      ${p.showAltitude ? `<line x1="150" y1="350" x2="263" y2="190" stroke="#E76F51" stroke-width="2" stroke-dasharray="6,4"/><text x="220" y="264" font-size="14" font-weight="700" fill="#E76F51">h</text>` : ''}
      <text x="128" y="114" font-size="18" font-weight="700" fill="#0F172A" font-family="serif">C</text>
      <text x="128" y="368" font-size="18" font-weight="700" fill="#0F172A" font-family="serif">A</text>
      <text x="502" y="368" font-size="18" font-weight="700" fill="#0F172A" font-family="serif">B</text>
      <text x="122" y="238" text-anchor="end" font-size="16" font-weight="700" fill="#0E7490">${esc(p.sideA || 'b = 3')}</text>
      <text x="320" y="382" text-anchor="middle" font-size="16" font-weight="700" fill="#0E7490">${esc(p.sideB || 'a = 4')}</text>
      <text x="342" y="218" font-size="16" font-weight="700" fill="#C84B31">${esc(p.sideC || 'c = 5')}</text>
      ${p.angleLabel ? `<text x="426" y="338" font-size="14" font-weight="700" fill="#D97706">${esc(p.angleLabel)}</text>` : ''}
    `;
  } else if (p.shape === 'isosceles_triangle') {
    content = `
      <polygon points="320,96 150,356 490,356" fill="#FEF3C7" fill-opacity="0.55" stroke="#D97706" stroke-width="3" stroke-linejoin="round"/>
      ${p.showAltitude ? `<line x1="320" y1="96" x2="320" y2="356" stroke="#0E7490" stroke-width="2" stroke-dasharray="6,4"/><polyline points="320,336 340,336 340,356" fill="none" stroke="#0E7490" stroke-width="1.8"/><text x="330" y="245" font-size="15" font-weight="700" fill="#0E7490">h</text>` : ''}
      <text x="320" y="82" text-anchor="middle" font-size="18" font-weight="700" font-family="serif">A</text>
      <text x="130" y="368" font-size="18" font-weight="700" font-family="serif">B</text>
      <text x="502" y="368" font-size="18" font-weight="700" font-family="serif">C</text>
      <text x="210" y="220" text-anchor="end" font-size="15" font-weight="700" fill="#B45309">${esc(p.sideA || 'AB = 5')}</text>
      <text x="430" y="220" font-size="15" font-weight="700" fill="#B45309">${esc(p.sideB || 'AC = 5')}</text>
      <text x="320" y="388" text-anchor="middle" font-size="15" font-weight="700" fill="#B45309">${esc(p.sideC || 'BC = 6')}</text>
    `;
  } else if (p.shape === 'circle_chord') {
    content = `
      <circle cx="320" cy="240" r="140" fill="#EFF6FF" fill-opacity="0.55" stroke="#2563EB" stroke-width="3"/>
      <circle cx="320" cy="240" r="4" fill="#1E293B"/>
      <text x="304" y="232" font-size="16" font-weight="700" font-family="serif">O</text>
      <line x1="210" y1="326" x2="430" y2="326" stroke="#DC2626" stroke-width="3"/>
      <line x1="320" y1="240" x2="210" y2="326" stroke="#0E7490" stroke-width="2" stroke-dasharray="5,4"/>
      <line x1="320" y1="240" x2="430" y2="326" stroke="#0E7490" stroke-width="2" stroke-dasharray="5,4"/>
      ${p.showAltitude ? `<line x1="320" y1="240" x2="320" y2="326" stroke="#059669" stroke-width="2.2"/><polyline points="320,310 336,310 336,326" fill="none" stroke="#059669" stroke-width="1.8"/><text x="332" y="286" font-size="14" font-weight="700" fill="#059669">${esc(p.sideB || 'd')}</text>` : ''}
      <text x="192" y="340" font-size="17" font-weight="700" font-family="serif">A</text>
      <text x="438" y="340" font-size="17" font-weight="700" font-family="serif">B</text>
      <text x="245" y="274" font-size="15" font-weight="700" fill="#0E7490">${esc(p.sideA || 'r')}</text>
      <text x="320" y="352" text-anchor="middle" font-size="15" font-weight="700" fill="#DC2626">${esc(p.sideC || '弦 AB')}</text>
    `;
  } else {
    content = `
      <polygon points="210,130 430,130 510,340 130,340" fill="#F0FDF4" stroke="#059669" stroke-width="3" stroke-linejoin="round"/>
      ${p.showAltitude ? `<line x1="210" y1="130" x2="210" y2="340" stroke="#E76F51" stroke-width="2" stroke-dasharray="6,4"/><polyline points="210,320 230,320 230,340" fill="none" stroke="#E76F51" stroke-width="1.8"/><text x="220" y="242" font-size="15" font-weight="700" fill="#E76F51">h</text>` : ''}
      <text x="320" y="116" text-anchor="middle" font-size="15" font-weight="700" fill="#047857">${esc(p.sideA || '上底 a')}</text>
      <text x="320" y="372" text-anchor="middle" font-size="15" font-weight="700" fill="#047857">${esc(p.sideB || '下底 b')}</text>
      <text x="488" y="236" font-size="15" font-weight="700" fill="#047857">${esc(p.sideC || '腰')}</text>
    `;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect x="0" y="0" width="${W}" height="${H}" rx="16" fill="#FFFFFF" stroke="#DCE6EE" stroke-width="2"/>
  <text x="28" y="38" font-size="18" font-weight="700" fill="#1E293B" font-family="'Noto Sans SC', sans-serif">${esc(p.title || '标准几何图形')}</text>
  ${content}
</svg>`;
}

// ────────────────────── 8. MATH BAR / SEGMENT MODEL ──────────────────────

function renderMathBarModelSvg(p: MathBarModelParams): string {
  const rows = p.rows && p.rows.length > 0 ? p.rows : [];
  const W = 740;
  const H = Math.max(250, 128 + rows.length * 64 + (p.showTotalBrace ? 40 : 0));
  const maxVal = Math.max(1, ...rows.map((r) => Math.max(0.5, r.value)));
  const barLeft = 148;
  const maxBarW = 420;

  const rowMarkup = rows
    .map((r, i) => {
      const y = 78 + i * 64;
      const bw = Math.max(54, (r.value / maxVal) * maxBarW);
      const col = r.color || '#F48C56';
      const valText = r.isUnknown ? `? ${r.unit}` : `${r.value}${r.unit}`;
      return `<g>
        <text x="${barLeft - 16}" y="${y + 26}" text-anchor="end" font-size="16" font-weight="700" fill="#334155" font-family="'Noto Sans SC', sans-serif">${esc(r.label)}</text>
        <rect x="${barLeft}" y="${y}" width="${bw.toFixed(1)}" height="40" rx="10" fill="${col}" fill-opacity="0.22" stroke="${col}" stroke-width="2.4"/>
        <text x="${(barLeft + bw / 2).toFixed(1)}" y="${y + 26}" text-anchor="middle" font-size="15.5" font-weight="700" fill="#1E293B" font-family="'Noto Sans SC', sans-serif">${esc(valText)}</text>
      </g>`;
    })
    .join('');

  let braceMarkup = '';
  if (p.showTotalBrace && rows.length >= 2) {
    const bx = barLeft + maxBarW + 20;
    const yTop = 82;
    const yBot = 78 + (rows.length - 1) * 64 + 36;
    const yMid = (yTop + yBot) / 2;
    braceMarkup = `<g>
      <path d="M ${bx},${yTop} C ${bx + 18},${yTop} ${bx + 14},${yMid - 8} ${bx + 26},${yMid} C ${bx + 14},${yMid + 8} ${bx + 18},${yBot} ${bx},${yBot}" fill="none" stroke="#0E7490" stroke-width="2.8" stroke-linecap="round"/>
      <rect x="${bx + 34}" y="${yMid - 18}" width="104" height="36" rx="18" fill="#ECFEFF" stroke="#0E7490" stroke-width="1.8"/>
      <text x="${bx + 86}" y="${yMid + 6}" text-anchor="middle" font-size="15" font-weight="700" fill="#0E7490" font-family="'Noto Sans SC', sans-serif">${esc(p.totalLabel || '共 ？')}</text>
    </g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect x="0" y="0" width="${W}" height="${H}" rx="16" fill="#FFFDF9" stroke="#F0E1CE" stroke-width="2"/>
  <text x="28" y="38" font-size="18" font-weight="700" fill="#43322D" font-family="'Noto Sans SC', sans-serif">${esc(p.title || '线段图 / 和差倍直观模型')}</text>
  ${rowMarkup}
  ${braceMarkup}
</svg>`;
}

// ────────────────────── UNIFIED DISPATCHER, RESOLVER & CATALOG ──────────────────────

export function renderQisiWidgetSvg(config: QisiWidgetConfig): string {
  switch (config.kind) {
    case 'world_map':
      return renderWorldMapSvg(config.params);
    case 'china_map':
      return renderChinaMapSvg(config.params);
    case 'unit_circle':
      return renderUnitCircleSvg(config.params);
    case 'formula_flowchart':
      return renderFormulaFlowchartSvg(config.params);
    case 'number_line':
      return renderNumberLineSvg(config.params);
    case 'coord_plane':
      return renderCoordPlaneSvg(config.params);
    case 'physics_force':
      return renderPhysicsForceSvg(config.params);
    case 'circuit_diagram':
      return renderCircuitDiagramSvg(config.params);
    case 'geometry_figure':
      return renderGeometryFigureSvg(config.params);
    case 'math_bar_model':
      return renderMathBarModelSvg(config.params);
  }
}

export function renderQisiWidgetDataUrl(config: QisiWidgetConfig): string {
  return `data:image/svg+xml;base64,${utf8ToBase64(renderQisiWidgetSvg(config))}`;
}

export const QISI_WIDGET_CATALOG: readonly QisiWidgetCatalogItem[] = [
  {
    kind: 'unit_circle',
    category: '数学教具',
    name: '单位圆与三角旋转合成图',
    badge: '高中数学高频',
    description: '精准绘制单位圆、正交坐标轴、旋转角 α/β 与余弦正弦投影，彻底告别手画坐标轴穿模。',
    defaultWidth: 400,
    defaultHeight: 356,
    defaultConfig: {
      kind: 'unit_circle',
      params: {
        title: '两次旋转的坐标合成',
        angleAlphaDeg: 32,
        angleBetaDeg: 36,
        showBeta: true,
        showProjections: true,
        footerFormula: 'P(θ) = (cos θ, sin θ) · 旋转合成即和差角公式',
      },
    },
  },
  {
    kind: 'formula_flowchart',
    category: '思维导图',
    name: '结构化公式生成链 / 流程图',
    badge: '零重叠推导链',
    description: '自动计算节点间距、箭头与双分支标签，彻底杜绝标签压线和末尾空盒，支持高中数理化推导链。',
    defaultWidth: 430,
    defaultHeight: 360,
    defaultConfig: {
      kind: 'formula_flowchart',
      params: {
        title: '公式生成链',
        steps: [
          { title: '旋转坐标 · 复数乘法同构', tone: 'slate' },
          { title: '和差角公式', edgeLabel: '坐标合成', tone: 'mint' },
          { title: '二倍角 · 降幂公式', edgeLabel: '特例 / 反解', tone: 'blue' },
        ],
        branches: [
          { edgeLabel: '投影归一', title: '辅助角公式', tone: 'blue' },
          { edgeLabel: '和差化积', title: '积化和差公式', tone: 'amber' },
        ],
      },
    },
  },
  {
    kind: 'china_map',
    category: '地理地图',
    name: '标准中国地图（合规版）',
    badge: '含台湾及南海九段线',
    description: '内置完整疆域、台湾省、海南岛、钓鱼岛及南海诸岛九段线附图，可开关长江黄河、秦岭淮河线与胡焕庸线。',
    defaultWidth: 480,
    defaultHeight: 384,
    defaultConfig: {
      kind: 'china_map',
      params: {
        title: '中国地理标准教学示意地图',
        highlightRegions: ['华东地区'],
        showRivers: true,
        showQinlingHuaihe: true,
        showHuLine: false,
        showCities: true,
        pins: [],
      },
    },
  },
  {
    kind: 'world_map',
    category: '地理地图',
    name: '世界地理矢量地图',
    badge: '七大洲四大洋',
    description: '等距圆柱投影，支持高亮大洲、赤道/回归线/极圈经纬网及自定义课堂地标图钉。',
    defaultWidth: 520,
    defaultHeight: 289,
    defaultConfig: {
      kind: 'world_map',
      params: {
        title: '世界地理大洲与经纬网示意图',
        highlightContinents: ['亚洲'],
        showGraticule: true,
        showLabels: true,
        pins: [{ label: '丝绸之路起点', lon: 108.9, lat: 34.3 }],
      },
    },
  },
  {
    kind: 'coord_plane',
    category: '数学教具',
    name: '坐标系与函数图像',
    badge: '初/高中数学',
    description: '实时绘制一次函数、二次抛物线、反比例函数与正弦曲线，自动标出顶点或截距。',
    defaultWidth: 450,
    defaultHeight: 330,
    defaultConfig: {
      kind: 'coord_plane',
      params: {
        title: '二次函数图像与顶点分析',
        fnType: 'quadratic',
        a: 1,
        b: -2,
        c: -3,
        xRange: 6,
        yRange: 6,
        showGrid: true,
        showKeyPoints: true,
      },
    },
  },
  {
    kind: 'physics_force',
    category: '物理教具',
    name: '物理受力分析图',
    badge: '水平/斜面倾角可调',
    description: '一键切换水平面与斜面，实时拖动倾角 θ，自由开关 G / N / f / F 及重力正交分解虚线。',
    defaultWidth: 450,
    defaultHeight: 304,
    defaultConfig: {
      kind: 'physics_force',
      params: {
        title: '粗糙斜面上物体的受力分析',
        mode: 'incline',
        angleDeg: 30,
        massLabel: 'm',
        showGravity: true,
        showNormal: true,
        showFriction: true,
        showApplied: false,
        showDecomposition: true,
      },
    },
  },
  {
    kind: 'circuit_diagram',
    category: '物理教具',
    name: '初/高中基础电路图',
    badge: '串联/并联可调',
    description: '一键切换串联与并联、开关闭合/断开、电阻/灯泡、电流表/电压表及电流方向箭头。',
    defaultWidth: 460,
    defaultHeight: 280,
    defaultConfig: {
      kind: 'circuit_diagram',
      params: {
        title: '串联电路与电压表测量示意',
        topology: 'series',
        switchClosed: true,
        componentType: 'resistor',
        label1: 'R₁',
        label2: 'R₂',
        showAmmeter: true,
        showVoltmeter: true,
        showCurrentArrows: true,
      },
    },
  },
  {
    kind: 'geometry_figure',
    category: '数学教具',
    name: '标准几何图形标注',
    badge: '勾股/圆/梯形',
    description: '内置直角三角形、等腰三角形、圆与弦心距、梯形，支持自定义边长、角度与高线。',
    defaultWidth: 420,
    defaultHeight: 288,
    defaultConfig: {
      kind: 'geometry_figure',
      params: {
        title: '勾股定理直角三角形示意',
        shape: 'right_triangle',
        sideA: 'b = 3',
        sideB: 'a = 4',
        sideC: 'c = 5',
        angleLabel: '37°',
        showAltitude: false,
      },
    },
  },
  {
    kind: 'number_line',
    category: '数学教具',
    name: '数轴与不等式解集',
    badge: '初中数学',
    description: '可调最小/最大刻度、实心/空心点标记及开闭区间阴影，一键演示不等式组解集。',
    defaultWidth: 500,
    defaultHeight: 172,
    defaultConfig: {
      kind: 'number_line',
      params: {
        title: '数轴与不等式解集演示',
        min: -4,
        max: 6,
        step: 1,
        markedPoints: [{ value: 0, label: '原点', filled: true }],
        intervalStart: -1,
        intervalEnd: 3,
        intervalStartClosed: true,
        intervalEndClosed: false,
      },
    },
  },
  {
    kind: 'math_bar_model',
    category: '数学教具',
    name: '线段图 / 看图列式模型',
    badge: '小学/初中高频',
    description: '平滑矢量大括号，杜绝字符错位，支持自定义每段数量、单位、未知量问号与总计括号。',
    defaultWidth: 480,
    defaultHeight: 210,
    defaultConfig: {
      kind: 'math_bar_model',
      params: {
        title: '看图列式：部分与总数关系',
        rows: [
          { label: '铅笔', value: 3, unit: '支', color: '#F48C56' },
          { label: '橡皮', value: 2, unit: '块', color: '#5BA8DF' },
        ],
        totalLabel: '共 ? 件',
        showTotalBrace: true,
      },
    },
  },
];

/**
 * Resolves a model-emitted `qisi-widget:<kind>` or structured `{ kind, params }`
 * slot into a deterministic crisp SVG data URL + editable alt metadata!
 */
export function resolveQisiWidgetSpec(
  rawSrc?: string,
  rawWidgetObj?: unknown,
): { src: string; alt: string } | null {
  let config: QisiWidgetConfig | null = null;
  if (rawWidgetObj && typeof rawWidgetObj === 'object' && 'kind' in rawWidgetObj) {
    const obj = rawWidgetObj as { kind?: string; params?: Record<string, unknown> };
    const found = QISI_WIDGET_CATALOG.find((c) => c.kind === obj.kind);
    if (found) {
      config = {
        kind: found.kind,
        params: {
          ...(found.defaultConfig.params as unknown as Record<string, unknown>),
          ...(obj.params || {}),
        },
      } as unknown as QisiWidgetConfig;
    }
  } else if (rawSrc && rawSrc.startsWith('widget:')) {
    const body = rawSrc.slice('widget:'.length).trim();
    const qIdx = body.indexOf('?');
    const kind = (qIdx >= 0 ? body.slice(0, qIdx) : body).trim();
    const found = QISI_WIDGET_CATALOG.find((c) => c.kind === kind);
    if (found) {
      let extra: Record<string, unknown> = {};
      if (qIdx >= 0) {
        const rawParam = body.slice(qIdx + 1).trim();
        try {
          extra = JSON.parse(decodeURIComponent(rawParam)) as Record<string, unknown>;
        } catch {
          // Ignore malformed inline query params and fall back to defaults
        }
      }
      config = {
        kind: found.kind,
        params: {
          ...(found.defaultConfig.params as unknown as Record<string, unknown>),
          ...extra,
        },
      } as unknown as QisiWidgetConfig;
    }
  }
  if (!config) return null;
  return {
    src: renderQisiWidgetDataUrl(config),
    alt: encodeQisiWidgetAlt(config),
  };
}
