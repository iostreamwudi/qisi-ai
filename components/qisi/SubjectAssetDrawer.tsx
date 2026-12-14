'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, MapPin, Plus, SlidersHorizontal, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import type { PPTImageElement } from '@openmaic/dsl';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useStageStore } from '@/lib/store';
import type { SlideContent } from '@/lib/types/stage';
import {
  decodeQisiWidgetAlt,
  encodeQisiWidgetAlt,
  QISI_WIDGET_CATALOG,
  renderQisiWidgetDataUrl,
  type QisiWidgetConfig,
  type QisiWidgetKind,
} from '@/lib/qisi/stem-svg-widgets';
import { cn } from '@/lib/utils';

const CHINA_REGION_OPTIONS = [
  '东北地区',
  '华北地区',
  '华东地区',
  '华中地区',
  '华南地区',
  '西南地区',
  '西北地区',
  '台湾省',
  '海南省',
];

const WORLD_CONTINENT_OPTIONS = ['亚洲', '欧洲', '非洲', '北美洲', '南美洲', '大洋洲', '南极洲'];

export function SubjectAssetDrawer({
  open,
  onOpenChange,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const currentScene = useStageStore((s) => s.getCurrentScene());
  const updateScene = useStageStore((s) => s.updateScene);

  const [category, setCategory] = useState<'全部' | '地理地图' | '数学教具' | '物理教具' | '思维导图'>('全部');
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [config, setConfig] = useState<QisiWidgetConfig>(QISI_WIDGET_CATALOG[0].defaultConfig);

  // Detect any Qisi widgets already placed on the current slide for live re-tweaking
  const existingWidgets = useMemo(() => {
    if (!currentScene || currentScene.content.type !== 'slide') return [];
    const slide = (currentScene.content as SlideContent).canvas;
    const found: { elementId: string; config: QisiWidgetConfig }[] = [];
    for (const el of slide.elements) {
      if (el.type === 'image') {
        const decoded = decodeQisiWidgetAlt((el as PPTImageElement & { alt?: string }).alt);
        if (decoded) found.push({ elementId: el.id, config: decoded });
      }
    }
    return found;
  }, [currentScene]);

  useEffect(() => {
    if (!open) return;
    if (existingWidgets.length > 0 && !editingElementId) {
      setEditingElementId(existingWidgets[0].elementId);
      setConfig(existingWidgets[0].config);
    }
  }, [open, existingWidgets, editingElementId]);

  const previewUrl = useMemo(() => renderQisiWidgetDataUrl(config), [config]);

  const filteredCatalog = useMemo(
    () =>
      category === '全部'
        ? QISI_WIDGET_CATALOG
        : QISI_WIDGET_CATALOG.filter((item) => item.category === category),
    [category],
  );

  const selectCatalogKind = (kind: QisiWidgetKind) => {
    const item = QISI_WIDGET_CATALOG.find((c) => c.kind === kind);
    if (!item) return;
    setEditingElementId(null);
    setConfig(JSON.parse(JSON.stringify(item.defaultConfig)) as QisiWidgetConfig);
  };

  const applyToSlide = (mode: 'insert' | 'update') => {
    if (!currentScene || currentScene.content.type !== 'slide') {
      toast.error('请先打开一页幻灯片再插入教具或地图');
      return;
    }
    const content = currentScene.content as SlideContent;
    const dataUrl = renderQisiWidgetDataUrl(config);
    const altMeta = encodeQisiWidgetAlt(config);
    const catalogItem = QISI_WIDGET_CATALOG.find((c) => c.kind === config.kind);

    if (mode === 'update' && editingElementId) {
      const nextElements = content.canvas.elements.map((el) =>
        el.id === editingElementId && el.type === 'image'
          ? ({ ...el, src: dataUrl, fixedRatio: true, alt: altMeta } as PPTImageElement)
          : el,
      );
      updateScene(currentScene.id, {
        content: { ...content, canvas: { ...content.canvas, elements: nextElements } },
      });
      toast.success(`已实时更新「${catalogItem?.name ?? '教具'}」参数`);
      onOpenChange(false);
      return;
    }

    const w = catalogItem?.defaultWidth ?? 460;
    const h = catalogItem?.defaultHeight ?? 300;
    const newEl: PPTImageElement & { alt?: string } = {
      id: `qisi_widget_${Date.now().toString(36)}`,
      type: 'image',
      src: dataUrl,
      left: Math.round((1000 - w) / 2),
      top: Math.round(Math.max(106, (562.5 - h) / 2 + 14)),
      width: w,
      height: h,
      rotate: 0,
      fixedRatio: true,
      alt: altMeta,
    };
    updateScene(currentScene.id, {
      content: {
        ...content,
        canvas: {
          ...content.canvas,
          elements: [...content.canvas.elements, newEl],
        },
      },
    });
    toast.success(`已插入「${catalogItem?.name ?? '教具'}」到当前页（可拖动缩放，随时回来调参数）`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[920px] p-0 overflow-hidden">
        <div className="border-b border-border/70 px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-[16.5px] font-semibold">
            <MapPin className="size-4 text-[#0e7490]" />
            内置学科矢量教具与合规地图库
          </DialogTitle>
          <DialogDescription className="mt-1 text-[12.5px]">
            零延迟离线矢量生成，支持右侧实时调参；中国地图严格内置完整台湾省及南海诸岛九段线附图，导出 PPTX / PDF 均自动高清渲染。
          </DialogDescription>
        </div>

        <div className="grid max-h-[74vh] grid-cols-1 divide-y divide-border/70 md:grid-cols-[310px_1fr] md:divide-x md:divide-y-0">
          {/* Left: Catalog + existing slide widgets */}
          <div className="flex flex-col overflow-y-auto p-4 space-y-3 bg-muted/20">
            {existingWidgets.length > 0 ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <SlidersHorizontal className="size-3.5" />
                  本页已有教具（点击实时调参）
                </div>
                {existingWidgets.map((w, idx) => {
                  const cat = QISI_WIDGET_CATALOG.find((c) => c.kind === w.config.kind);
                  const active = editingElementId === w.elementId;
                  return (
                    <button
                      key={w.elementId}
                      type="button"
                      onClick={() => {
                        setEditingElementId(w.elementId);
                        setConfig(w.config);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[12px] transition-colors',
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-emerald-500/20 bg-background hover:border-emerald-500/50',
                      )}
                    >
                      <span className="truncate">
                        #{idx + 1} {cat?.name ?? w.config.kind}
                      </span>
                      {active ? <Check className="size-3.5 shrink-0" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-1">
              {(['全部', '数学教具', '思维导图', '物理教具', '地理地图'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCategory(tab)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors',
                    category === tab
                      ? 'bg-[#0e7490] text-white'
                      : 'bg-background border border-border/70 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              {filteredCatalog.map((item) => {
                const selected = !editingElementId && config.kind === item.kind;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    data-testid={`qisi-widget-card-${item.kind}`}
                    onClick={() => selectCatalogKind(item.kind)}
                    className={cn(
                      'w-full rounded-xl border p-2.5 text-left transition-all',
                      selected
                        ? 'border-[#0e7490] bg-[#0e7490]/[0.07] shadow-2xs'
                        : 'border-border/70 bg-background hover:border-[#0e7490]/40',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-foreground">{item.name}</span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                        {item.badge}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live Preview + Parameter Tweaker */}
          <div className="flex flex-col overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-center rounded-xl border border-border/80 bg-[#f8fafc] p-3 dark:bg-zinc-900/50">
              <img
                src={previewUrl}
                alt="教具实时预览"
                className="max-h-[260px] w-auto rounded-lg object-contain shadow-xs"
              />
            </div>

            {/* Dynamic Parameter Editor */}
            <div className="space-y-3 rounded-xl border border-border/70 bg-background p-4">
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
                <SlidersHorizontal className="size-3.5 text-[#0e7490]" />
                实时参数调节
              </div>

              <WidgetParamForm config={config} onChange={setConfig} />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="h-9 rounded-lg border border-border px-4 text-[13px] hover:bg-muted"
              >
                取消
              </button>
              {editingElementId ? (
                <>
                  <button
                    type="button"
                    onClick={() => applyToSlide('insert')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#0e7490]/40 px-3.5 text-[13px] font-medium text-[#0e7490] hover:bg-[#0e7490]/10"
                  >
                    <Plus className="size-3.5" />
                    另存为新元素
                  </button>
                  <button
                    type="button"
                    data-testid="qisi-widget-apply-btn"
                    onClick={() => applyToSlide('update')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-[13px] font-medium text-white hover:bg-emerald-700"
                  >
                    <Sparkles className="size-3.5" />
                    更新本页该教具
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-testid="qisi-widget-insert-btn"
                  onClick={() => applyToSlide('insert')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0e7490] px-4 text-[13px] font-medium text-white hover:bg-[#0c637a]"
                >
                  <Plus className="size-3.5" />
                  插入当前幻灯片
                </button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function WidgetParamForm({
  config,
  onChange,
}: {
  readonly config: QisiWidgetConfig;
  readonly onChange: (next: QisiWidgetConfig) => void;
}) {
  if (config.kind === 'unit_circle') {
    const p = config.params;
    return (
      <div className="space-y-3 text-[12.5px]">
        <input
          type="text"
          value={p.title}
          onChange={(e) => onChange({ kind: 'unit_circle', params: { ...p, title: e.target.value } })}
          placeholder="图标题"
          className="h-8 w-full rounded-lg border border-border px-2.5"
        />
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-[11.5px] text-muted-foreground">旋转角 α = {p.angleAlphaDeg}°</span>
            <input
              type="range"
              min={10}
              max={85}
              value={p.angleAlphaDeg}
              onChange={(e) =>
                onChange({ kind: 'unit_circle', params: { ...p, angleAlphaDeg: Number(e.target.value) } })
              }
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11.5px] text-muted-foreground">旋转角 β = {p.angleBetaDeg}°</span>
            <input
              type="range"
              min={10}
              max={80}
              value={p.angleBetaDeg}
              onChange={(e) =>
                onChange({ kind: 'unit_circle', params: { ...p, angleBetaDeg: Number(e.target.value) } })
              }
              className="w-full"
            />
          </label>
        </div>
        <div className="flex gap-4">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={p.showBeta}
              onChange={(e) => onChange({ kind: 'unit_circle', params: { ...p, showBeta: e.target.checked } })}
            />
            <span>显示二次旋转 β 与 P(α+β)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={p.showProjections}
              onChange={(e) =>
                onChange({ kind: 'unit_circle', params: { ...p, showProjections: e.target.checked } })
              }
            />
            <span>显示 cos/sin 投影虚线</span>
          </label>
        </div>
        <input
          type="text"
          value={p.footerFormula}
          onChange={(e) =>
            onChange({ kind: 'unit_circle', params: { ...p, footerFormula: e.target.value } })
          }
          placeholder="底部核心公式胶囊"
          className="h-8 w-full rounded-lg border border-border px-2.5"
        />
      </div>
    );
  }

  if (config.kind === 'formula_flowchart') {
    const p = config.params;
    return (
      <div className="space-y-2.5 text-[12.5px]">
        <input
          type="text"
          value={p.title}
          onChange={(e) =>
            onChange({ kind: 'formula_flowchart', params: { ...p, title: e.target.value } })
          }
          placeholder="流程图标题"
          className="h-8 w-full rounded-lg border border-border px-2.5"
        />
        {p.steps.map((st, idx) => (
          <div key={idx} className="grid grid-cols-[1fr_110px] gap-1.5">
            <input
              type="text"
              value={st.title}
              onChange={(e) => {
                const steps = p.steps.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s));
                onChange({ kind: 'formula_flowchart', params: { ...p, steps } });
              }}
              placeholder={`节点 ${idx + 1} 文字`}
              className="h-8 rounded-lg border border-border px-2"
            />
            <input
              type="text"
              value={st.edgeLabel || ''}
              onChange={(e) => {
                const steps = p.steps.map((s, i) =>
                  i === idx ? { ...s, edgeLabel: e.target.value } : s,
                );
                onChange({ kind: 'formula_flowchart', params: { ...p, steps } });
              }}
              placeholder="箭头标签"
              className="h-8 rounded-lg border border-border px-2"
            />
          </div>
        ))}
        {(p.branches ?? []).length > 0 ? (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {(p.branches ?? []).map((br, idx) => (
              <input
                key={idx}
                type="text"
                value={br.title}
                onChange={(e) => {
                  const branches = (p.branches ?? []).map((b, i) =>
                    i === idx ? { ...b, title: e.target.value } : b,
                  );
                  onChange({ kind: 'formula_flowchart', params: { ...p, branches } });
                }}
                placeholder={`底部分支 ${idx + 1}`}
                className="h-8 rounded-lg border border-border px-2"
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  if (config.kind === 'china_map') {
    const p = config.params;
    const toggleRegion = (reg: string) => {
      const set = new Set(p.highlightRegions);
      if (set.has(reg)) set.delete(reg);
      else set.add(reg);
      onChange({ kind: 'china_map', params: { ...p, highlightRegions: Array.from(set) } });
    };
    return (
      <div className="space-y-3 text-[12.5px]">
        <input
          type="text"
          value={p.title}
          onChange={(e) => onChange({ kind: 'china_map', params: { ...p, title: e.target.value } })}
          placeholder="地图标题"
          className="h-8 w-full rounded-lg border border-border px-2.5 text-[12.5px]"
        />
        <div className="flex flex-wrap gap-3">
          {[
            { key: 'showRivers', label: '长江/黄河' },
            { key: 'showQinlingHuaihe', label: '秦岭—淮河线' },
            { key: 'showHuLine', label: '胡焕庸线' },
            { key: 'showCities', label: '主要城市' },
          ].map((opt) => (
            <label key={opt.key} className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(p[opt.key as keyof typeof p])}
                onChange={(e) =>
                  onChange({
                    kind: 'china_map',
                    params: { ...p, [opt.key]: e.target.checked },
                  })
                }
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
        <div>
          <div className="mb-1.5 text-[11.5px] text-muted-foreground">高亮区域（可多选）：</div>
          <div className="flex flex-wrap gap-1.5">
            {CHINA_REGION_OPTIONS.map((reg) => {
              const active = p.highlightRegions.includes(reg);
              return (
                <button
                  key={reg}
                  type="button"
                  onClick={() => toggleRegion(reg)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11.5px] transition-colors',
                    active
                      ? 'border-[#0e7490] bg-[#0e7490] text-white'
                      : 'border-border bg-muted/40 text-foreground hover:border-[#0e7490]/50',
                  )}
                >
                  {reg}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (config.kind === 'world_map') {
    const p = config.params;
    const toggleCont = (cont: string) => {
      const set = new Set(p.highlightContinents);
      if (set.has(cont)) set.delete(cont);
      else set.add(cont);
      onChange({ kind: 'world_map', params: { ...p, highlightContinents: Array.from(set) } });
    };
    return (
      <div className="space-y-3 text-[12.5px]">
        <input
          type="text"
          value={p.title}
          onChange={(e) => onChange({ kind: 'world_map', params: { ...p, title: e.target.value } })}
          placeholder="地图标题"
          className="h-8 w-full rounded-lg border border-border px-2.5 text-[12.5px]"
        />
        <div className="flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={p.showGraticule}
              onChange={(e) =>
                onChange({ kind: 'world_map', params: { ...p, showGraticule: e.target.checked } })
              }
            />
            <span>显示赤道/回归线/极圈</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={p.showLabels}
              onChange={(e) =>
                onChange({ kind: 'world_map', params: { ...p, showLabels: e.target.checked } })
              }
            />
            <span>显示大洲大洋名称</span>
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {WORLD_CONTINENT_OPTIONS.map((cont) => {
            const active = p.highlightContinents.includes(cont);
            return (
              <button
                key={cont}
                type="button"
                onClick={() => toggleCont(cont)}
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-[11.5px]',
                  active
                    ? 'border-[#0e7490] bg-[#0e7490] text-white'
                    : 'border-border bg-muted/40 text-foreground',
                )}
              >
                {cont}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (config.kind === 'physics_force') {
    const p = config.params;
    return (
      <div className="space-y-3 text-[12.5px]">
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={p.title}
            onChange={(e) => onChange({ kind: 'physics_force', params: { ...p, title: e.target.value } })}
            placeholder="图标题"
            className="h-8 rounded-lg border border-border px-2.5"
          />
          <select
            value={p.mode}
            onChange={(e) =>
              onChange({
                kind: 'physics_force',
                params: { ...p, mode: e.target.value as 'flat' | 'incline' },
              })
            }
            className="h-8 rounded-lg border border-border bg-background px-2.5"
          >
            <option value="incline">粗糙斜面模型</option>
            <option value="flat">水平桌面模型</option>
          </select>
        </div>
        {p.mode === 'incline' ? (
          <div className="flex items-center gap-3">
            <span className="shrink-0 text-muted-foreground">斜面倾角 θ = {p.angleDeg}°</span>
            <input
              type="range"
              min={12}
              max={52}
              value={p.angleDeg}
              onChange={(e) =>
                onChange({
                  kind: 'physics_force',
                  params: { ...p, angleDeg: Number(e.target.value) },
                })
              }
              className="flex-1"
            />
          </div>
        ) : null}
        <div className="flex flex-wrap gap-3">
          {[
            { k: 'showGravity', label: '重力 G' },
            { k: 'showNormal', label: '支持力 N' },
            { k: 'showFriction', label: '摩擦力 f' },
            { k: 'showApplied', label: '外力 F' },
            { k: 'showDecomposition', label: '重力正交分解' },
          ].map((item) => (
            <label key={item.k} className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(p[item.k as keyof typeof p])}
                onChange={(e) =>
                  onChange({
                    kind: 'physics_force',
                    params: { ...p, [item.k]: e.target.checked },
                  })
                }
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>
    );
  }

  if (config.kind === 'coord_plane') {
    const p = config.params;
    return (
      <div className="space-y-3 text-[12.5px]">
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={p.title}
            onChange={(e) => onChange({ kind: 'coord_plane', params: { ...p, title: e.target.value } })}
            className="h-8 rounded-lg border border-border px-2.5"
          />
          <select
            value={p.fnType}
            onChange={(e) =>
              onChange({
                kind: 'coord_plane',
                params: { ...p, fnType: e.target.value as typeof p.fnType },
              })
            }
            className="h-8 rounded-lg border border-border bg-background px-2.5"
          >
            <option value="quadratic">二次函数 y = ax² + bx + c</option>
            <option value="linear">一次函数 y = ax + b</option>
            <option value="inverse">反比例函数 y = a/x + b</option>
            <option value="sine">正弦函数 y = a·sin(bx) + c</option>
          </select>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(['a', 'b', 'c'] as const).map((coeff) => (
            <label key={coeff} className="flex items-center gap-1.5">
              <span className="w-6 font-mono font-semibold">{coeff}=</span>
              <input
                type="number"
                step="0.5"
                value={p[coeff]}
                onChange={(e) =>
                  onChange({
                    kind: 'coord_plane',
                    params: { ...p, [coeff]: Number(e.target.value) || 0 },
                  })
                }
                className="h-8 w-full rounded-lg border border-border px-2"
              />
            </label>
          ))}
        </div>
      </div>
    );
  }

  if (config.kind === 'circuit_diagram') {
    const p = config.params;
    return (
      <div className="space-y-3 text-[12.5px]">
        <div className="grid grid-cols-2 gap-2">
          <select
            value={p.topology}
            onChange={(e) =>
              onChange({
                kind: 'circuit_diagram',
                params: { ...p, topology: e.target.value as 'series' | 'parallel' },
              })
            }
            className="h-8 rounded-lg border border-border bg-background px-2.5"
          >
            <option value="series">串联电路</option>
            <option value="parallel">并联电路</option>
          </select>
          <select
            value={p.componentType}
            onChange={(e) =>
              onChange({
                kind: 'circuit_diagram',
                params: { ...p, componentType: e.target.value as 'resistor' | 'bulb' },
              })
            }
            className="h-8 rounded-lg border border-border bg-background px-2.5"
          >
            <option value="resistor">定值电阻 (R₁ / R₂)</option>
            <option value="bulb">小灯泡 (L₁ / L₂)</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-3">
          {[
            { k: 'switchClosed', label: '开关闭合' },
            { k: 'showAmmeter', label: '显示电流表 A' },
            { k: 'showVoltmeter', label: '显示电压表 V' },
            { k: 'showCurrentArrows', label: '标注电流方向 I' },
          ].map((item) => (
            <label key={item.k} className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(p[item.k as keyof typeof p])}
                onChange={(e) =>
                  onChange({
                    kind: 'circuit_diagram',
                    params: { ...p, [item.k]: e.target.checked },
                  })
                }
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>
    );
  }

  if (config.kind === 'geometry_figure') {
    const p = config.params;
    return (
      <div className="space-y-3 text-[12.5px]">
        <div className="grid grid-cols-2 gap-2">
          <select
            value={p.shape}
            onChange={(e) =>
              onChange({
                kind: 'geometry_figure',
                params: { ...p, shape: e.target.value as typeof p.shape },
              })
            }
            className="h-8 rounded-lg border border-border bg-background px-2.5"
          >
            <option value="right_triangle">直角三角形（勾股）</option>
            <option value="isosceles_triangle">等腰三角形</option>
            <option value="circle_chord">圆与弦心距</option>
            <option value="trapezoid">梯形</option>
          </select>
          <label className="inline-flex items-center gap-1.5 cursor-pointer px-2">
            <input
              type="checkbox"
              checked={p.showAltitude}
              onChange={(e) =>
                onChange({ kind: 'geometry_figure', params: { ...p, showAltitude: e.target.checked } })
              }
            />
            <span>显示高 / 弦心距</span>
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            value={p.sideA}
            onChange={(e) => onChange({ kind: 'geometry_figure', params: { ...p, sideA: e.target.value } })}
            placeholder="标注 1"
            className="h-8 rounded-lg border border-border px-2"
          />
          <input
            type="text"
            value={p.sideB}
            onChange={(e) => onChange({ kind: 'geometry_figure', params: { ...p, sideB: e.target.value } })}
            placeholder="标注 2"
            className="h-8 rounded-lg border border-border px-2"
          />
          <input
            type="text"
            value={p.sideC}
            onChange={(e) => onChange({ kind: 'geometry_figure', params: { ...p, sideC: e.target.value } })}
            placeholder="标注 3"
            className="h-8 rounded-lg border border-border px-2"
          />
        </div>
      </div>
    );
  }

  if (config.kind === 'number_line') {
    const p = config.params;
    return (
      <div className="space-y-3 text-[12.5px]">
        <div className="grid grid-cols-4 gap-2">
          <label className="space-y-1">
            <span className="text-[11px] text-muted-foreground">最小值</span>
            <input
              type="number"
              value={p.min}
              onChange={(e) => onChange({ kind: 'number_line', params: { ...p, min: Number(e.target.value) } })}
              className="h-8 w-full rounded-lg border border-border px-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-muted-foreground">最大值</span>
            <input
              type="number"
              value={p.max}
              onChange={(e) => onChange({ kind: 'number_line', params: { ...p, max: Number(e.target.value) } })}
              className="h-8 w-full rounded-lg border border-border px-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-muted-foreground">区间起点</span>
            <input
              type="number"
              value={p.intervalStart ?? ''}
              onChange={(e) =>
                onChange({
                  kind: 'number_line',
                  params: { ...p, intervalStart: e.target.value === '' ? null : Number(e.target.value) },
                })
              }
              className="h-8 w-full rounded-lg border border-border px-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-muted-foreground">区间终点</span>
            <input
              type="number"
              value={p.intervalEnd ?? ''}
              onChange={(e) =>
                onChange({
                  kind: 'number_line',
                  params: { ...p, intervalEnd: e.target.value === '' ? null : Number(e.target.value) },
                })
              }
              className="h-8 w-full rounded-lg border border-border px-2"
            />
          </label>
        </div>
        <div className="flex gap-4">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={p.intervalStartClosed}
              onChange={(e) =>
                onChange({ kind: 'number_line', params: { ...p, intervalStartClosed: e.target.checked } })
              }
            />
            <span>起点实心（含端点）</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={p.intervalEndClosed}
              onChange={(e) =>
                onChange({ kind: 'number_line', params: { ...p, intervalEndClosed: e.target.checked } })
              }
            />
            <span>终点实心（含端点）</span>
          </label>
        </div>
      </div>
    );
  }

  // math_bar_model
  const p = config.params;
  return (
    <div className="space-y-2.5 text-[12.5px]">
      <div className="grid grid-cols-2 gap-2">
        <input
          type="text"
          value={p.title}
          onChange={(e) => onChange({ kind: 'math_bar_model', params: { ...p, title: e.target.value } })}
          placeholder="模型标题"
          className="h-8 rounded-lg border border-border px-2.5"
        />
        <input
          type="text"
          value={p.totalLabel}
          onChange={(e) => onChange({ kind: 'math_bar_model', params: { ...p, totalLabel: e.target.value } })}
          placeholder="大括号总计文字（如 共 ? 支）"
          className="h-8 rounded-lg border border-border px-2.5"
        />
      </div>
      {p.rows.map((row, idx) => (
        <div key={idx} className="grid grid-cols-[1fr_72px_56px_auto] items-center gap-1.5">
          <input
            type="text"
            value={row.label}
            onChange={(e) => {
              const rows = p.rows.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r));
              onChange({ kind: 'math_bar_model', params: { ...p, rows } });
            }}
            className="h-8 rounded-lg border border-border px-2"
          />
          <input
            type="number"
            min={1}
            value={row.value}
            onChange={(e) => {
              const rows = p.rows.map((r, i) =>
                i === idx ? { ...r, value: Math.max(1, Number(e.target.value) || 1) } : r,
              );
              onChange({ kind: 'math_bar_model', params: { ...p, rows } });
            }}
            className="h-8 rounded-lg border border-border px-2"
          />
          <input
            type="text"
            value={row.unit}
            onChange={(e) => {
              const rows = p.rows.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r));
              onChange({ kind: 'math_bar_model', params: { ...p, rows } });
            }}
            className="h-8 rounded-lg border border-border px-2"
          />
          <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(row.isUnknown)}
              onChange={(e) => {
                const rows = p.rows.map((r, i) =>
                  i === idx ? { ...r, isUnknown: e.target.checked } : r,
                );
                onChange({ kind: 'math_bar_model', params: { ...p, rows } });
              }}
            />
            <span>标?</span>
          </label>
        </div>
      ))}
    </div>
  );
}
