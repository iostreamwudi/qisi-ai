/**
 * Qisi AI K12 10 Pedagogical Golden Slide Layout Blueprints + Stage Visual Differentiation.
 *
 * Shared between:
 *  - Course generation prompt enrichment (`@openmaic/generation`)
 *  - Single-slide quick rescue API (`/api/stages/[id]/rescue-slide`)
 *  - Anytime insert-question slide generator
 */

export type SlideBlueprintId =
  | 'cover_storybook'
  | 'hero_concept_split'
  | 'three_step_ladder'
  | 'left_visual_right_notes'
  | 'comparison_vs_cards'
  | 'worked_example_reveal'
  | 'experiment_inquiry_flow'
  | 'formula_derivation_board'
  | 'timeline_or_cause_chain'
  | 'summary_homework_board';

export interface SlideBlueprintSpec {
  readonly id: SlideBlueprintId;
  readonly name: string;
  readonly shortName: string;
  readonly pedagogicalRole: string;
  readonly layoutGuide: string;
}

export const K12_SLIDE_BLUEPRINTS: readonly SlideBlueprintSpec[] = [
  {
    id: 'cover_storybook',
    name: '情境封面页',
    shortName: '情境封面',
    pedagogicalRole: '开篇点题、学段与教材版本徽章、生活悬念导入',
    layoutGuide:
      '顶部左上角放置教材版本与学段胶囊徽章（y=56）；左侧（x=68, w=560）放主标题（36-40px 粗体）+ 悬念引导副标题（20px）+ 3 个本课关键词圆角标签；右侧（x=660, w=270）留白给柔和装饰卡片或萌系教具贴纸。',
  },
  {
    id: 'hero_concept_split',
    name: '核心概念双栏卡',
    shortName: '概念双栏',
    pedagogicalRole: '新知定义 + 生活直觉类比左右呼应',
    layoutGuide:
      '顶栏标题（y=48, h=52）；下方 55/45 双圆角白卡（y=124, h=360，gap=24）：左卡（x=60, w=480）用醒目色条标注核心定义与关键条件；右卡（x=564, w=376）用柔和浅底色卡片呈现生活类比/直观案例。',
  },
  {
    id: 'three_step_ladder',
    name: '三阶探秘阶梯卡',
    shortName: '三阶阶梯',
    pedagogicalRole: '解题三步法、探究环节递进或知识层层深入',
    layoutGuide:
      '顶栏标题（y=48）；中区横向 3 张等宽圆角卡片（x=60/366/672, w=282, y=132, h=320），每卡顶部居中一个正圆数字徽章（1/2/3，直径 42px，文字严格居中）+ 简短步骤标题 + 2-3 行要点；底部可加一条轻提示横幅（y=470）。',
  },
  {
    id: 'left_visual_right_notes',
    name: '左图右解 60/40 分栏',
    shortName: '左图右解',
    pedagogicalRole: '展示地图、理科教具图、实验示意图配右侧精讲要点',
    layoutGuide:
      '顶栏标题（y=48）；左侧（x=60, w=520, y=120, h=380）为浅底视觉框放图示/示意图/地图；右侧（x=604, w=336, y=120）纵向排布 3 张紧凑圆角要点卡（每卡 h=112，gap=22），每卡不超过 28 字。',
  },
  {
    id: 'comparison_vs_cards',
    name: '易错迷思红绿对比卡',
    shortName: '红绿对比',
    pedagogicalRole: '辨析高频易错点、常见误区 vs 科学正解',
    layoutGuide:
      '顶栏标题（y=48）；左右双大卡对比（y=124, h=350）：左卡（x=60, w=425）柔粉红顶边标注「❌ 常见误区」；中间居中圆形 VS 徽章（x=482, y=278）；右卡（x=515, w=425）柔薄荷绿顶边标注「✅ 科学正解与避坑口诀」。',
  },
  {
    id: 'worked_example_reveal',
    name: '典例精讲与分步揭示页',
    shortName: '典例精讲',
    pedagogicalRole: '随堂原题/奥赛压轴题讲解，支持点击分步揭示答案',
    layoutGuide:
      '顶栏标题（y=44）；上方通栏圆角题干卡（x=60, y=108, w=880, h=145）清晰呈现完整题干与已知条件；下方左右分栏（y=272, h=235）：左下（x=60, w=320）为「💡 思路点拨」；右下（x=400, w=540）为「✅ 规范解答」（元素 id 必须以 qisi-reveal-1 开头，支持全屏上课时点击分步揭示）。',
  },
  {
    id: 'experiment_inquiry_flow',
    name: '实验探究四步流程',
    shortName: '实验探究',
    pedagogicalRole: '物理/化学/生物实验设计、控制变量法与现象结论',
    layoutGuide:
      '顶栏标题（y=48）；中区 2×2 四宫格圆角卡（w=428, h=176, gap=24）：左上「提出猜想」、右上「器材与控制变量」、左下「实验现象记录」、右下「实验结论与误差分析」，配淡色序号角标。',
  },
  {
    id: 'formula_derivation_board',
    name: '公式推导与意义拆解板',
    shortName: '公式拆解',
    pedagogicalRole: '核心公式/定理高亮展示 + 各物理量单位与适用边界',
    layoutGuide:
      '顶栏标题（y=48）；中上居中大号公式高亮圆角板（x=120, y=118, w=760, h=124，配醒目边框与柔光底）；下方横向 3 张参数拆解卡（y=268, h=215, w=282）分别解释符号含义、国际单位及适用前提。',
  },
  {
    id: 'timeline_or_cause_chain',
    name: '时间轴 / 因果链演化',
    shortName: '时间因果链',
    pedagogicalRole: '历史演进、文章脉络、地理成因链、生物过程',
    layoutGuide:
      '顶栏标题（y=48）；中部横向贯穿圆润连接线（y=285），上下错落或横向排列 4 张圆角节点卡（w=204, h=260, gap=20），每卡顶部标年代/阶段胶囊，内部 1 句核心因果。',
  },
  {
    id: 'summary_homework_board',
    name: '课堂小结与分层闯关页',
    shortName: '小结与闯关',
    pedagogicalRole: '全课知识结构化收束 + 基础/进阶分层课后任务',
    layoutGuide:
      '顶栏标题（y=48）；左侧（x=60, w=450, y=122, h=380）为「📌 本课板书金句/知识树」卡片；右侧（x=534, w=406, y=122）上下两张分层作业卡：上卡「🌱 基础巩固必做」（h=178）、下卡「🚀 思维进阶挑战」（h=178）。',
  },
];

export const K12_BLUEPRINT_PROMPT_BLOCK = `
## 【Qisi AI 教学黄金版式与分学段视觉铁律】
1. **10 套教学黄金版式轮换（严禁连续两页撞版！）**：
   每页必须根据教学环节从以下 10 套成熟版式中择优选用，相邻页面严禁重复同一骨架：
   ${K12_SLIDE_BLUEPRINTS.map((b, i) => `(${i + 1}) ${b.name}（${b.id}）：${b.layoutGuide}`).join('\n   ')}

2. **小 / 初 / 高强视觉分化（杜绝千篇一律）**：
   - **小学（1–6 年级）**：奶油暖底（#FFFBF2 / #FEF9EF）、大圆角卡片（18-20px）、超大字号（标题 34-38px、正文 ≥20px）、每页不超过 45 字、多用短句与生活实物类比，严禁密密麻麻文字墙。
   - **初中（7–9 年级）**：清新薄荷/晴空手账底（#F5FBF8 / #F5F8FD）、轻盈圆角（14-16px）、正文字号 17-19px、突出「易错迷思对比」「实验控制变量」「典例分步拆解」。
   - **高中（高一–高三）**：温润象牙纸底（#FAF9F6）、克制微圆角（10-12px）、严谨逻辑层级与公式推导板、正文字号 16-18px、留足板书演算与高阶变式空间。

3. **绝对版面防错位铁律**：
   - 严禁使用 ASCII 花括号 \`{\` \`}\` 或多行空格去手拼线段图/括号图/流程图！需要大括号、数轴、坐标系、受力图、电路图、地图时，请用清晰文字卡片留出右侧/左侧视觉区，由教师通过内建参数化矢量教具一键插入。
   - **合规红线**：严禁使用 SVG 自由路径或零散形状手绘中国地图轮廓！若本页涉及中国地理，只需留出地图展示框并注明「请点击右上角【教具/地图】插入标准中国地图」，确保领土完整合规。
   - 圆形序号徽章（1/2/3）必须把文字垂直水平居中，绝不贴底边；文本元素字数宁少勿溢，留白 ≥ 35%。
   - **典例答案分步揭示**：若本页包含参考答案或分步解析，将答案文本框的 \`id\` 命名为 \`qisi-reveal-1\`、\`qisi-reveal-2\`，方便老师全屏上课时一键分步揭示。
`.trim();

export function pickNextBlueprint(currentHint?: string): SlideBlueprintSpec {
  const usable = K12_SLIDE_BLUEPRINTS.filter((b) => b.id !== 'cover_storybook');
  if (!currentHint) return usable[Math.floor(Math.random() * usable.length)];
  const idx = usable.findIndex((b) => b.id === currentHint || currentHint.includes(b.name));
  return usable[(idx + 1 + Math.floor(Math.random() * 2)) % usable.length];
}
