/**
 * K12 Production-Grade Pedagogical Specifications:
 *  1. 4-Tier Class Difficulty (`foundation` / `standard` / `advanced` / `olympiad`)
 *  2. High-Frequency K12 Textbook Knowledge Anchors (anti-hallucination & strict alignment)
 *  3. Uploaded Material Intent Types (`textbook_page` / `must_teach_question` / `reference`)
 *  4. 3 Built-In Word Export Templates + Custom School `.docx` Template Metadata
 */

export type ClassDifficultyId = 'foundation' | 'standard' | 'advanced' | 'olympiad';

export interface ClassDifficultySpec {
  readonly id: ClassDifficultyId;
  readonly label: string;
  readonly shortLabel: string;
  readonly emoji: string;
  readonly audience: string;
  readonly summary: string;
  readonly promptDirective: string;
}

export const CLASS_DIFFICULTY_SPECS: Record<ClassDifficultyId, ClassDifficultySpec> = {
  foundation: {
    id: 'foundation',
    label: '基础巩固班',
    shortLabel: '基础班',
    emoji: '🌱',
    audience: '基础薄弱 / 补弱提分',
    summary: '放慢节奏、拆细铺垫、多生活直观类比，随堂例题全为基础保底题',
    promptDirective:
      '【班型难度：基础巩固班】请显著放慢知识推进节奏，把抽象概念拆成 3–4 个低坡度直观台阶，大量使用贴近日常生活的类比与具象教具；随堂例题与作业以课本原基础题和仿写保底题为主，绝不出现偏难怪题或跳跃推导，重点建立学生自信心。',
  },
  standard: {
    id: 'standard',
    label: '常规平行班',
    shortLabel: '平行班',
    emoji: '📘',
    audience: '多数班级 / 课标达标',
    summary: '紧扣课本达标、基础+中等平稳衔接，精准打击高频易错迷思',
    promptDirective:
      '【班型难度：常规平行班（新课标达标）】严格紧扣课本主干与考纲达标要求，按「基础概念建立 → 课本标准例题 → 高频易错变式」平稳递进，确保 80% 以上学生当堂听懂会做，兼顾少量拓展思考题。',
  },
  advanced: {
    id: 'advanced',
    label: '实验培优班',
    shortLabel: '培优班',
    emoji: '🚀',
    audience: '重点班 / 冲刺高分',
    summary: '精简基础铺垫、强化一题多解、方法迁移与综合变式探究',
    promptDirective:
      '【班型难度：实验培优班】快速完成基础概念复习（压缩机械记忆时间），将 60% 以上课堂时间投入深度探究、一题多解、临界条件辨析与跨章节综合变式；随堂例题设置明显梯度，结尾给出高分压轴迁移题。',
  },
  olympiad: {
    id: 'olympiad',
    label: '竞赛 / 奥赛班',
    shortLabel: '奥赛班',
    emoji: '🏆',
    audience: '强基 / 学科竞赛 / 拔尖',
    summary: '直切高阶定理与核心技巧、深度思维链拆解、压轴与竞赛真题剖析',
    promptDirective:
      '【班型难度：竞赛 / 奥赛拔尖班】跳过冗长基础导入，直切核心定理的本质证明、高阶二级结论、构造法/极值法/数形结合等核心思想；深度拆解压轴题与竞赛级难题的思维切入点（为什么这样想、卡点怎么破），并保留教师自带上传原题的完整严谨证明。',
  },
};

export const CLASS_DIFFICULTY_LIST: readonly ClassDifficultySpec[] = [
  CLASS_DIFFICULTY_SPECS.foundation,
  CLASS_DIFFICULTY_SPECS.standard,
  CLASS_DIFFICULTY_SPECS.advanced,
  CLASS_DIFFICULTY_SPECS.olympiad,
];

export function normalizeClassDifficulty(raw?: string | null): ClassDifficultyId {
  if (raw === 'foundation' || raw === 'standard' || raw === 'advanced' || raw === 'olympiad') {
    return raw;
  }
  const s = (raw || '').trim();
  if (/奥赛|竞赛|强基/.test(s)) return 'olympiad';
  if (/培优|重点|实验班|拔高/.test(s)) return 'advanced';
  if (/基础|补弱|学困/.test(s)) return 'foundation';
  return 'standard';
}

export function buildClassDifficultyPrompt(difficulty?: ClassDifficultyId | string | null): string {
  const spec = CLASS_DIFFICULTY_SPECS[normalizeClassDifficulty(difficulty)];
  return spec.promptDirective;
}

export type UploadedMaterialIntent = 'textbook_page' | 'must_teach_question' | 'reference';

export interface TextbookChapterAnchor {
  readonly id: string;
  readonly subjectKeywords: readonly string[];
  readonly topicKeywords: readonly string[];
  readonly editions?: readonly string[];
  readonly textbookTitle: string;
  readonly coreConcepts: string;
  readonly textbookExperimentsOrExamples: string;
  readonly forbiddenForwardConcepts: string;
  readonly columnStyle: string;
}

/**
 * High-frequency K12 Textbook Knowledge Anchors (2024 New Curriculum Aligned).
 * Prevents LLM cross-edition hallucination and out-of-scope forward formulas.
 */
export const TEXTBOOK_CHAPTER_ANCHORS: readonly TextbookChapterAnchor[] = [
  {
    id: 'elem-math-add-sub-10',
    subjectKeywords: ['数学'],
    topicKeywords: ['10以内', '十以内', '看图列式', '大括号', '6~10的认识'],
    textbookTitle: '小学数学 · 一年级上册 · 6~10 的认识和加减法（看图列式）',
    coreConcepts: '用大括号表示合起来的总数，问号在大括号下求总数用加法，问号在一侧求部分用减法；熟练掌握数的分与合与“一图四式”。',
    textbookExperimentsOrExamples: '课本情境：小兔采蘑菇 / 企鹅图 / 青蛙跳荷叶 / 摆圆片与小棒，看懂“图里有什么 → 怎样解答 → 解答正确吗”三步。',
    forbiddenForwardConcepts: '严禁提前使用 20 以内进位加法（凑十法）、两位数竖式、未知数 x 方程或乘除法。',
    columnStyle: '人教版“做一做 / 练一练”；北师大版“练一练 / 试一试”。',
  },
  {
    id: 'elem-math-four-ops',
    subjectKeywords: ['数学'],
    topicKeywords: ['四则运算', '运算顺序', '含括号'],
    textbookTitle: '小学数学 · 四年级下册 · 第一单元 四则运算（2024 人教版）',
    coreConcepts: '加减法与乘除法的意义及互逆关系（加数+加数=和、被减数-减数=差、因数×因数=积、被除数÷除数=商）；0 的运算特性（0不能作除数）；同级从左到右、异级先乘除后加减；有小括号先算小括号里面，再算中括号里面。',
    textbookExperimentsOrExamples: '课本原题精准锚点：① 青藏铁路例1：西宁到格尔木铁路长 814 km，格尔木到拉萨铁路长 1142 km，求西宁到拉萨总长（814+1142=1956 km）及两道互逆减法例题；② 例4 含括号演算：96÷12+4×2 → 96÷(12+4)×2 → 96÷[(12+4)×2] 对比括号如何改变运算顺序；③ 例5 租船问题：32 人春游，大船限乘 6 人租金 30 元，小船限乘 4 人租金 24 元，按“先比单人成本（大船 5 元/人更便宜）→ 尽量租大船 → 调整空座”得出 4 条大船 + 2 条小船 = 168 元（最省钱，0 空座）！',
    forbiddenForwardConcepts: '严禁引入负数运算、字母代数化简、分式方程或初中移项变号法则。',
    columnStyle: '人教版“做一做 / 解决问题（阅读与理解—分析与解答—回顾与反思）”。',
  },
  {
    id: 'elem-math-fraction-intro',
    subjectKeywords: ['数学'],
    topicKeywords: ['分数的初步认识', '几分之一', '几分之几'],
    textbookTitle: '小学数学 · 三年级上册 · 分数的初步认识',
    coreConcepts: '建立“平均分”这一核心前提，认识 1/2、1/4 等几分之一及分数各部分名称（分子、分数线、分母），会比较同分子或同分母简单分数大小。',
    textbookExperimentsOrExamples: '课本情境：分月饼 / 折正方形纸涂色表示 1/4，对比不同折法为何都表示 1/4。',
    forbiddenForwardConcepts: '严禁提前引入异分母通分、最大公因数约分或假分数与带分数互化（五年级下册内容）。',
    columnStyle: '人教版“折一折、画一画、做一做”。',
  },
  {
    id: 'mid-math-pythagoras',
    subjectKeywords: ['数学'],
    topicKeywords: ['勾股定理', '直角三角形三边'],
    textbookTitle: '初中数学 · 八年级下册 · 勾股定理',
    coreConcepts: '直角三角形两直角边平方和等于斜边平方（a² + b² = c²），理解数形结合与割补面积法证明思路。',
    textbookExperimentsOrExamples: '课本情境：毕达哥拉斯地板砖等腰直角三角形面积观察、网格纸画直角三角形验证、赵爽弦图（2002 年国际数学家大会会徽）面积拼图证明。',
    forbiddenForwardConcepts: '严禁提前使用余弦定理（高中）、三角函数 sin/cos（九年级下册）或空间解析几何距离公式。',
    columnStyle: '人教版“探究 / 思考 / 阅读与思考（勾股定理的证明）”。',
  },
  {
    id: 'mid-math-quadratic',
    subjectKeywords: ['数学'],
    topicKeywords: ['二次函数', '抛物线', '顶点式'],
    textbookTitle: '初中数学 · 九年级上册 · 二次函数',
    coreConcepts: '一般式 y = ax² + bx + c (a≠0) 与顶点式 y = a(x-h)² + k 的配方转化；开口方向、对称轴、顶点坐标、增减性与实际利润/拱桥最值问题。',
    textbookExperimentsOrExamples: '课本情境：正方体表面积、比赛场次、抛球轨迹与涵洞拱桥建系建模；用描点法画出 y = x² 再平移得到 y = a(x-h)² + k。',
    forbiddenForwardConcepts: '严禁使用导数求极值（高中选择性必修）或圆锥曲线焦点准线定义。',
    columnStyle: '人教版“探究 / 思考 / 归纳 / 信息技术应用”。',
  },
  {
    id: 'mid-physics-pressure',
    subjectKeywords: ['物理'],
    topicKeywords: ['压强', '固体压强', '压力作用效果'],
    textbookTitle: '初中物理 · 八年级下册 · 压强',
    coreConcepts: '区分压力（垂直压在物体表面）与重力；压力作用效果与压力大小和受力面积有关（控制变量法）；压强定义式 p = F/S，单位帕斯卡（Pa = N/m²）；增大与减小压强的方法。',
    textbookExperimentsOrExamples: '课本实验：小桌压海绵（或沙子）+ 砝码探究压力作用效果（转换法看海绵凹陷程度 + 控制变量法）；生活实例：滑雪板、坦克履带、菜刀磨锋利、啄木鸟喙。',
    forbiddenForwardConcepts: '本节（固体压强）严禁提前引入液体压强公式 p = ρgh（下一节）、阿基米德原理或伯努利方程。',
    columnStyle: '人教版“想想议议 / 实验 / 想想做做 / 科学世界”；沪科版“迷你实验室 / 交流与讨论”。',
  },
  {
    id: 'mid-physics-buoyancy',
    subjectKeywords: ['物理'],
    topicKeywords: ['浮力', '阿基米德原理'],
    textbookTitle: '初中物理 · 八年级下册 · 浮力与阿基米德原理',
    coreConcepts: '浮力方向竖直向上；称重法测浮力 F浮 = G - F示；阿基米德原理 F浮 = G排 = ρ液 g V排（强调 V排 是排开液体体积而非物体总体积）。',
    textbookExperimentsOrExamples: '课本实验：弹簧测力计 + 溢水杯 + 小桶 + 金属块，分四步测出 G物、F拉、G总、G桶，对比 F浮 与 G排。',
    forbiddenForwardConcepts: '严禁使用流体力学纳维-斯托克斯方程或微积分推导。',
    columnStyle: '人教版“实验：探究浮力的大小跟排开液体所受重力的关系 / 想想议议”。',
  },
  {
    id: 'mid-physics-ohm',
    subjectKeywords: ['物理'],
    topicKeywords: ['欧姆定律', '电流与电压和电阻的关系'],
    textbookTitle: '初中物理 · 九年级全一册 · 欧姆定律',
    coreConcepts: '导体中的电流跟导体两端电压成正比、跟导体电阻成反比（I = U/R）；强调“同一导体、同一时刻”以及 R = U/I 是测量计算式而非决定式（电阻由材料/长度/横截面积/温度决定）。',
    textbookExperimentsOrExamples: '课本实验：定值电阻（5Ω/10Ω/15Ω）+ 滑动变阻器（作用1：改变定值电阻两端电压；作用2：换大电阻后保持电压不变）+ 电流表/电压表。',
    forbiddenForwardConcepts: '严禁提前引入闭合电路欧姆定律（高中电源内阻 r）或基尔霍夫定律。',
    columnStyle: '人教版“实验 / 想想议议 / 科学世界”。',
  },
  {
    id: 'mid-chem-co2',
    subjectKeywords: ['化学'],
    topicKeywords: ['二氧化碳制取', '二氧化碳的实验室制取'],
    textbookTitle: '初中化学 · 九年级上册 · 二氧化碳制取的研究',
    coreConcepts: '实验室用大理石（或石灰石）与稀盐酸反应制取 CO2（CaCO3 + 2HCl = CaCl2 + H2O + CO2↑）；固液不加热型发生装置 + 向上排空气法收集；验满用燃着木条放瓶口，检验用澄清石灰水。',
    textbookExperimentsOrExamples: '课本探究：对比碳酸钠粉末（太快）、浓盐酸（挥发 HCl 不纯）、稀硫酸（生成微溶 CaSO4 覆盖表面阻止反应）为何不选。',
    forbiddenForwardConcepts: '严禁使用高中离子方程式或化学平衡移动原理解释。',
    columnStyle: '人教版“探究 / 讨论 / 资料卡片”。',
  },
  {
    id: 'high-math-monotonicity',
    subjectKeywords: ['数学'],
    topicKeywords: ['函数单调性', '函数的单调性', '导数研究单调性'],
    textbookTitle: '高中数学 · 必修第一册 / 选择性必修 · 函数单调性',
    coreConcepts: '必修一用定义法（任取 x1 < x2 ∈ D，作差/作商判断 f(x1) - f(x2) 符号）；选择性必修二用导数符号（f\'(x) > 0 增，f\'(x) < 0 减），牢记“定义域优先”与单调区间不可用并集符号 ∪ 连接！',
    textbookExperimentsOrExamples: '课本例题：证明 f(x) = 1/x 在 (0, +∞) 单调递减；含参分类讨论单调区间（按导函数零点位置与定义域边界分类）。',
    forbiddenForwardConcepts: '高一必修第一册严禁提前使用求导公式；高二导数课严禁超纲引入洛必达法则作为高考答题主步（仅作验算思路）。',
    columnStyle: '人教 A 版“思考 / 探究 / 信息技术应用”。',
  },
  {
    id: 'high-physics-newton2',
    subjectKeywords: ['物理'],
    topicKeywords: ['牛顿第二定律', '受力分析', '斜面'],
    textbookTitle: '高中物理 · 必修第一册 · 牛顿第二定律与受力分析',
    coreConcepts: 'F合 = ma 的矢量性、瞬时性、同体性与独立性；正交分解法处理斜面/连接体问题，重点破除“下滑力是独立施力物体”的常见迷思。',
    textbookExperimentsOrExamples: '课本实验：槽码牵引小车在倾斜长木板上平衡摩擦力（补偿阻力），用打点计时器纸带测加速度 a，绘制 a-F 与 a-1/m 图像。',
    forbiddenForwardConcepts: '高一必修一阶段严禁提前使用动能定理、动量定理或拉格朗日方程替代牛顿运动定律主解。',
    columnStyle: '人教版“实验 / 思考与讨论 / 科学方法”。',
  },
  {
    id: 'high-math-trig-identities',
    subjectKeywords: ['数学'],
    topicKeywords: ['三角函数', '三角恒等变换', '和差角', '二倍角', '辅助角'],
    textbookTitle: '高中数学 · 人教 A 版必修第一册 · 第五章 三角函数与恒等变换',
    coreConcepts: '以单位圆旋转不变性推导出 cos(α-β) 作为全章唯一源头，由此依次派生和差角、二倍角、降幂与辅助角公式；核心解题思想是“看角（拆角凑角）、看名（切化弦）、看结构（齐次/对称/数形结合）”。',
    textbookExperimentsOrExamples: '课本主线：单位圆上两点 P1(cosα,sinα) 与 P2(cosβ,sinβ) 旋转角 -β 后弦长不变推得 cos(α-β)=cosαcosβ+sinαsinβ；典例：辅助角合一 a sin x + b cos x = √(a²+b²) sin(x+φ) 求最值与单调区间。',
    forbiddenForwardConcepts: '高一同步课严禁直接用复数欧拉公式 e^(iθ) 或导数替代单位圆几何推导（竞赛/拔尖班可作为拓展视野点拨）。',
    columnStyle: '人教 A 版“探究 / 思考 / 信息技术应用（单位圆动态演示）”。',
  },
  {
    id: 'elem-chinese-cao-chuan',
    subjectKeywords: ['语文'],
    topicKeywords: ['草船借箭', '诸葛亮', '周瑜'],
    textbookTitle: '小学语文 · 统编版五年级下册 · 第二单元《草船借箭》',
    coreConcepts: '按“起因（周瑜妒忌立军令状）—准备（向鲁肃借船备草把）—经过（大雾漫天擂鼓呐喊受箭）—结果（如期交箭周瑜自叹不如）”理清叙事脉络，透过人物言行体会诸葛亮的神机妙算（知天文、懂地理、识人心）。',
    textbookExperimentsOrExamples: '课本原文重点句：“这时候大雾漫天，江上的人连面对面都看不清”；“诸葛亮笑着说：‘雾这么大，曹操一定不敢派兵出来’”；结合船头朝西→掉头朝东的细节品析人物智慧。',
    forbiddenForwardConcepts: '紧扣五年级“初步学习阅读古典名著的方法”语文要素，不作过于晦涩的文言考据或脱离文本的政治厚黑解读。',
    columnStyle: '统编版“交流平台 / 词句段运用 / 课后思考题”。',
  },
  {
    id: 'mid-geo-china-territory',
    subjectKeywords: ['地理'],
    topicKeywords: ['中国疆域', '中国地形', '中国气候', '中国地图', '省级行政区'],
    textbookTitle: '初中地理 · 人教版八年级上册 · 中国的疆域与自然环境',
    coreConcepts: '我国位于亚欧大陆东部、太平洋西岸，海陆兼备；陆地面积约 960 万平方千米；领土四至点与 34 个省级行政区域；西高东低呈三级阶梯状分布的地势特征。',
    textbookExperimentsOrExamples: '课本读图规范：所有涉及中国版图的课件页必须且只能使用内置合规矢量地图 widget:china_map（完整包含台湾岛、海南岛、钓鱼岛及南海诸岛九段线附图），严禁任何简笔画或缺失岛屿的示意图！',
    forbiddenForwardConcepts: '严禁引入高中大气环流三圈环流定量推导或地转偏向力公式。',
    columnStyle: '人教版“读图思考 / 活动 / 阅读材料”。',
  },
];

export function matchTextbookAnchor(params: {
  subject?: string;
  topic?: string;
  textbookChapter?: string;
}): TextbookChapterAnchor | null {
  const subj = (params.subject || '').toLowerCase();
  const haystack = `${params.topic || ''} ${params.textbookChapter || ''}`.toLowerCase();
  if (!haystack.trim()) return null;

  for (const anchor of TEXTBOOK_CHAPTER_ANCHORS) {
    const subjMatch =
      !subj ||
      subj.includes('通用') ||
      anchor.subjectKeywords.some((k) => subj.includes(k.toLowerCase()));
    if (!subjMatch) continue;
    if (anchor.topicKeywords.some((k) => haystack.includes(k.toLowerCase()))) {
      return anchor;
    }
  }
  return null;
}

export function buildTextbookAnchorPrompt(params: {
  subject?: string;
  topic?: string;
  textbookChapter?: string;
  hasTextbookPhotoOrPdf?: boolean;
}): { anchor: TextbookChapterAnchor | null; promptBlock: string } {
  const anchor = matchTextbookAnchor(params);
  const lines: string[] = [];

  if (params.hasTextbookPhotoOrPdf) {
    lines.push(
      '【第一真源硬锁定 · 已上传课本原页/教材资料】教师已直接提供课本原页照片或原文资料！你必须将其视为最高优先级真源：严格还原其中的原例题、原实验器材步骤、原图示逻辑与术语，严禁自行编造与原页冲突的案例或超纲公式。',
    );
  }

  if (anchor) {
    lines.push(
      `【内置 2024 新课标课本锚点 · ${anchor.textbookTitle}】`,
      `- 课本核心概念界定：${anchor.coreConcepts}`,
      `- 课本原定实验/情境：${anchor.textbookExperimentsOrExamples}`,
      `- 严格禁止超纲红线：${anchor.forbiddenForwardConcepts}`,
      `- 教材原书栏目呼应：${anchor.columnStyle}`,
    );
  }

  return {
    anchor,
    promptBlock: lines.join('\n'),
  };
}

export type WordExportTemplateId =
  | 'standard_table'
  | 'detailed_literacy'
  | 'guided_sheet'
  | 'custom_school';

export interface SchoolDocxTemplate {
  readonly id: string;
  readonly name: string;
  readonly fileName: string;
  readonly headerFields: readonly string[];
  readonly sections: readonly string[];
  readonly uploadedAt: string;
}

export const WORD_TEMPLATE_OPTIONS: readonly {
  readonly id: Exclude<WordExportTemplateId, 'custom_school'>;
  readonly label: string;
  readonly badge: string;
  readonly description: string;
}[] = [
  {
    id: 'standard_table',
    label: '教务处标准表格式',
    badge: '默认 · 归档推荐',
    description: '紧凑 A4 表格、含授课班级/周次/教研组审阅签字栏与四栏教学过程表',
  },
  {
    id: 'detailed_literacy',
    label: '新课标核心素养详案式',
    badge: '公开课 / 赛课',
    description: '完整展开子技能迷思诊断、枢纽追问话术、三层分层脚手架与例题精析',
  },
  {
    id: 'guided_sheet',
    label: '学生导学案 / 学案式',
    badge: '课堂探究',
    description: '课前预习导学 + 课堂合作探究任务 + 当堂分层检测 + 课后反思',
  },
];
