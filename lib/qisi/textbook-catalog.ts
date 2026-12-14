export const UNIVERSAL_TEXTBOOK = '新课标通用版';

export type K12Stage = '小学' | '初中' | '高中';

export interface TextbookSelection {
  readonly stage?: K12Stage | '';
  readonly subject?: string;
  readonly version: string;
  readonly volume?: string;
  readonly chapter?: string;
  readonly isCustom?: boolean;
}

export interface TextbookUnit {
  readonly unit: string;
  readonly chapters: readonly string[];
}

export interface TextbookVolumeNode {
  readonly volume: string;
  readonly gradeHint: string;
  readonly units: readonly TextbookUnit[];
}

export interface EditionPedagogyRule {
  readonly name: string;
  readonly highlights: string;
  readonly columnStyle: string;
  readonly experimentalOrCaseStyle: string;
  readonly notationOrTermNote: string;
}

export const K12_STAGES: readonly K12Stage[] = ['小学', '初中', '高中'];

export const SUBJECTS_BY_STAGE: Record<K12Stage, readonly string[]> = {
  小学: ['小学语文', '小学数学', '小学英语', '小学科学', '道德与法治'],
  初中: [
    '初中语文',
    '初中数学',
    '初中英语',
    '初中物理',
    '初中化学',
    '初中生物',
    '初中历史',
    '初中地理',
    '道德与法治',
  ],
  高中: [
    '高中语文',
    '高中数学',
    '高中英语',
    '高中物理',
    '高中化学',
    '高中生物',
    '高中历史',
    '高中地理',
    '思想政治',
  ],
};

/**
 * Mainstream new-curriculum (2022 新课标 / 2024 新教材) publishers per subject.
 * Keyed by core subject keyword so both "物理" and "初中物理" / "高中物理" match cleanly.
 */
export const EDITIONS_BY_SUBJECT_KEY: Record<string, readonly string[]> = {
  语文: ['统编版（2024新版）'],
  历史: ['统编版（2024新版）'],
  道德与法治: ['统编版（2024新版）'],
  思想政治: ['统编版（2024新版）'],
  数学_小学: ['人教版（新版）', '北师大版（新版）', '苏教版（新版）', '青岛版', '冀教版', '西师大版'],
  数学_初中: ['人教版（2024新版）', '北师大版（2024新版）', '苏科版（2024新版）', '华师大版', '浙教版', '湘教版', '沪教版（五四制）'],
  数学_高中: ['人教A版（新版）', '人教B版（新版）', '北师大版（新版）', '苏教版（新版）', '湘教版', '沪教版'],
  英语_小学: ['人教版 PEP（2024新版）', '外研版（三年级起点·新版）', '译林版（新版）', '沪教牛津版', '冀教版'],
  英语_初中: ['人教版（2024新版）', '外研版（2024新版）', '译林版（2024新版）', '沪教版（牛津）', '仁爱版', '冀教版'],
  英语_高中: ['人教版（新版）', '外研版（新版）', '译林版（新版）', '北师大版（新版）', '沪教版'],
  物理_初中: ['人教版（2024新版）', '沪科版（2024新版）', '苏科版（2024新版）', '北师大版（2024新版）', '教科版（2024新版）'],
  物理_高中: ['人教版（新版）', '鲁科版（新版）', '粤教版（新版）', '沪科版（新版）', '教科版'],
  化学_初中: ['人教版（2024新版）', '沪教版（2024新版）', '鲁教版（五四制·新版）', '科粤版（2024新版）'],
  化学_高中: ['人教版（新版）', '鲁科版（新版）', '苏教版（新版）', '沪科版'],
  生物_初中: ['人教版（2024新版）', '北师大版（2024新版）', '苏科版（2024新版）', '济南版', '冀少版'],
  生物_高中: ['人教版（新版）', '浙科版', '苏教版', '北师大版'],
  地理_初中: ['人教版（2024新版）', '湘教版（2024新版）', '商务星球版', '中图版', '粤人版'],
  地理_高中: ['人教版（新版）', '湘教版（新版）', '鲁教版', '中图版'],
  科学_小学: ['教科版（新版）', '人教鄂教版', '苏教版', '青岛版', '浙教版'],
};

export function inferStageFromSubjectOrGrade(subject = '', gradeLevel = ''): K12Stage | '' {
  const combined = `${subject} ${gradeLevel}`;
  if (/小学|一年级|二年级|三年级|四年级|五年级|六年级|小[一二三四五六]/.test(combined)) {
    return '小学';
  }
  if (/初中|初一|初二|初三|七年级|八年级|九年级/.test(combined)) {
    return '初中';
  }
  if (/高中|高一|高二|高三|必修|选择性必修/.test(combined)) {
    return '高中';
  }
  return '';
}

export function getEditionsForSubject(subject = '', stage?: K12Stage | ''): readonly string[] {
  const resolvedStage = stage || inferStageFromSubjectOrGrade(subject);
  if (/语文/.test(subject)) return EDITIONS_BY_SUBJECT_KEY['语文'];
  if (/历史/.test(subject)) return EDITIONS_BY_SUBJECT_KEY['历史'];
  if (/道法|道德与法治/.test(subject)) return EDITIONS_BY_SUBJECT_KEY['道德与法治'];
  if (/政治|思想政治/.test(subject)) return EDITIONS_BY_SUBJECT_KEY['思想政治'];
  if (/科学/.test(subject)) return EDITIONS_BY_SUBJECT_KEY['科学_小学'];

  const base =
    /数学/.test(subject)
      ? '数学'
      : /英语/.test(subject)
        ? '英语'
        : /物理/.test(subject)
          ? '物理'
          : /化学/.test(subject)
            ? '化学'
            : /生物/.test(subject)
              ? '生物'
              : /地理/.test(subject)
                ? '地理'
                : '';

  if (base) {
    if (resolvedStage && EDITIONS_BY_SUBJECT_KEY[`${base}_${resolvedStage}`]) {
      return EDITIONS_BY_SUBJECT_KEY[`${base}_${resolvedStage}`];
    }
    return (
      EDITIONS_BY_SUBJECT_KEY[`${base}_初中`] ??
      EDITIONS_BY_SUBJECT_KEY[`${base}_高中`] ??
      EDITIONS_BY_SUBJECT_KEY[`${base}_小学`] ??
      []
    );
  }

  return ['人教版（2024新版）', '北师大版（2024新版）', '统编版（2024新版）', '苏教版（新版）', '外研版（新版）'];
}

/**
 * Edition-level pedagogical feature rules injected into AI prompts so generated
 * lesson plans and courseware genuinely respect textbook structure, experiments,
 * notation, and column conventions.
 */
export const EDITION_PEDAGOGY_GUIDE: readonly EditionPedagogyRule[] = [
  {
    name: '统编版',
    highlights: '遵循“人文主题 + 语文要素”双线组元（语文）或“大概念 + 史料实证/议题式教学”（历史/道法/思政）。',
    columnStyle: '贴合“单元导语 → 思考探究 → 积累拓展 → 课后微写作/议学任务”栏目节奏。',
    experimentalOrCaseStyle: '紧扣教材经典选篇、原书插图、历史材料研读框与“探究与分享”真实情境案例。',
    notationOrTermNote: '严格使用国家统编教材标准术语、核心素养表述与课标学业质量标准。',
  },
  {
    name: '人教',
    highlights: '知识逻辑体系严谨、台阶清晰，强调从生活现象归纳抽象概念，再回到生活应用。',
    columnStyle: '呼应“观察与思考 / 想想议议 / 演示实验 / 探究 / 科学世界 / 动手动脑学物理 / 练习与应用”栏目风格。',
    experimentalOrCaseStyle: '优先采用人教版经典教材实验（如海绵与小桌探究压强、斜面小车阻力实验、托里拆利/马德堡半球、赵爽弦图等），不串用他版冷门器材。',
    notationOrTermNote: '公式符号、单位写法与概念定义严格对齐人教版（含人教A/B版数学向量与函数记号、人教物理标准字母符号）。',
  },
  {
    name: '北师大',
    highlights: '突出“问题情境 → 建立模型 → 解释与应用”探究主线，留白与开放讨论空间大。',
    columnStyle: '呼应“情境引入 / 做一做 / 议一议 / 想一想 / 读一读 / 随堂练习”栏目节奏。',
    experimentalOrCaseStyle: '采用贴近日常生活的探究活动和动手操作，鼓励小组猜想与多解策略对比。',
    notationOrTermNote: '遵循北师大版知识编排顺序（例如部分章节前置/后置差异），不提前引用尚未学到的公式定理。',
  },
  {
    name: '沪科',
    highlights: '强调物理学史脉络、严谨因果推理与跨学科应用，栏目结构清晰。',
    columnStyle: '呼应“实验探究 / 迷你实验室 / 交流与讨论 / 信息窗 / 课后作业”栏目风格。',
    experimentalOrCaseStyle: '善用轻量化“迷你实验室”随堂小实验与教材科学史实导入新知。',
    notationOrTermNote: '严格遵守沪科版章序与前置知识边界（如力学/光学/电学顺序与人教版有别）。',
  },
  {
    name: '苏科',
    highlights: '“先做再悟、以活动驱动建构”特色鲜明，倡导低成本生活化实验器材。',
    columnStyle: '呼应“活动（做一做） / 信息库 / 生活·物理·社会（STS） / WWW（实践作业）”栏目风格。',
    experimentalOrCaseStyle: '优先设计贴合苏科版“活动”栏目的随堂体验实验与生活 STS 迁移案例。',
    notationOrTermNote: '遵循苏科版章节编排与概念引入方式，不越界超纲。',
  },
  {
    name: '苏教',
    highlights: '注重问题链层层递进、思维方法提炼与情境化素养测评。',
    columnStyle: '呼应“问题情境 / 学生活动 / 意义建构 / 数学运用（或交流与讨论） / 回顾反思”五步节拍。',
    experimentalOrCaseStyle: '精选贴合苏教版教材例题阶梯与实验探究的典型素材。',
    notationOrTermNote: '严格遵守苏教版术语规范与选修/必修模块边界。',
  },
  {
    name: '外研',
    highlights: '强调大观念单元整体教学、真实跨文化语境与“理解—实践—迁移”英语学习活动观。',
    columnStyle: '呼应“Starting out / Understanding ideas / Using language / Developing ideas / Presenting ideas”梯度。',
    experimentalOrCaseStyle: '围绕真实交际任务、语篇结构分析与主题意义探究设计课堂活动。',
    notationOrTermNote: '严格遵循外研版单元语法项目与词汇表范围，不超纲引入未学从句/时态。',
  },
  {
    name: '译林',
    highlights: '以语篇读写融合与综合技能（Integrated skills）见长，语言输入扎实。',
    columnStyle: '呼应“Welcome to the unit / Reading / Grammar / Integrated skills / Study skills / Task”模块节奏。',
    experimentalOrCaseStyle: '注重文本细节梳理、词块积累与产出型 Task 写作/表达任务。',
    notationOrTermNote: '严格对齐译林版语法进度与核心词组表述。',
  },
  {
    name: '鲁科',
    highlights: '强调学科核心素养与科学探究方法论，注重“联想·质疑 → 活动·探究 → 迁移·应用”。',
    columnStyle: '呼应“联想·质疑 / 活动·探究 / 交流·研讨 / 迁移·应用 / 追根寻源”栏目节奏。',
    experimentalOrCaseStyle: '围绕教材核心实验方案与微项目实践展开探究。',
    notationOrTermNote: '严格遵守鲁科版（鲁教版）模块知识顺序与符号规范。',
  },
  {
    name: '教科',
    highlights: '高度重视科学探究实践、动手观察记录与实证推理（尤其在小学科学与初中物理中）。',
    columnStyle: '呼应“聚焦 → 探索 → 研讨 → 拓展”四环节科学探究结构。',
    experimentalOrCaseStyle: '注重记录单、对比实验变量控制与学生亲历实证过程。',
    notationOrTermNote: '严格贴合教科版学段概念发展梯度，语言儿童化/直观化且科学准确。',
  },
  {
    name: '沪教',
    highlights: '强调思维严谨、跨学科综合与五四制/海派精细化阶梯训练。',
    columnStyle: '贴合“情景引入 → 探究新知 → 例题精讲 → 课堂练习 → 拓展阅读”节拍。',
    experimentalOrCaseStyle: '注重贴近现代城市生活与工程实践的建模例题。',
    notationOrTermNote: '注意五四制与六三制年级对应关系，严格不超纲。',
  },
  {
    name: '湘教',
    highlights: '注重图文结合、区域案例分析（地理）与直观几何/代数思维（数学）。',
    columnStyle: '呼应“探究 / 活动 / 阅读 / 思考”栏目与读图析图训练。',
    experimentalOrCaseStyle: '优先结合中国与世界典型区域案例及可视化图表展开分析。',
    notationOrTermNote: '严格对齐湘教版章节编排与课标要求。',
  },
];

export function findEditionPedagogyRule(version: string): EditionPedagogyRule | null {
  const clean = (version || '').trim();
  if (!clean || clean === UNIVERSAL_TEXTBOOK) return null;
  return EDITION_PEDAGOGY_GUIDE.find((rule) => clean.includes(rule.name)) ?? null;
}

/**
 * Structured K12 New-Curriculum Volume -> Unit -> Chapter Catalog
 * Key format: `${subjectKey}` (e.g. '小学数学', '初中物理', '高中数学', etc.) -> edition keyword -> volumes.
 * Supports cascading Stage -> Subject -> Edition -> Volume -> Chapter selection.
 */
const DEFAULT_VOLUMES_BY_STAGE: Record<K12Stage, readonly string[]> = {
  小学: [
    '一年级上册', '一年级下册',
    '二年级上册', '二年级下册',
    '三年级上册', '三年级下册',
    '四年级上册', '四年级下册',
    '五年级上册', '五年级下册',
    '六年级上册', '六年级下册',
  ],
  初中: ['七年级上册', '七年级下册', '八年级上册', '八年级下册', '九年级上册', '九年级下册'],
  高中: ['必修第一册', '必修第二册', '必修第三册', '选择性必修第一册', '选择性必修第二册', '选择性必修第三册'],
};

const STRUCTURED_CHAPTER_TREE: Record<string, readonly TextbookVolumeNode[]> = {
  // ── 初中物理 · 人教版（2024新版） ──
  '初中物理::人教': [
    {
      volume: '八年级上册',
      gradeHint: '初二',
      units: [
        { unit: '第一章 机械运动', chapters: ['第1节 长度和时间的测量', '第2节 运动的描述', '第3节 运动的快慢', '第4节 速度的测量'] },
        { unit: '第二章 声现象', chapters: ['第1节 声音的产生与传播', '第2节 声音的特性', '第3节 声的利用', '第4节 噪声的危害和控制'] },
        { unit: '第三章 物态变化', chapters: ['第1节 温度', '第2节 熔化和凝固', '第3节 汽化和液化', '第4节 升华和凝华'] },
        { unit: '第四章 光现象', chapters: ['第1节 光的直线传播', '第2节 光的反射', '第3节 平面镜成像', '第4节 光的折射', '第5节 光的色散'] },
        { unit: '第五章 透镜及其应用', chapters: ['第1节 透镜', '第2节 生活中的透镜', '第3节 凸透镜成像的规律', '第4节 眼睛和眼镜'] },
        { unit: '第六章 质量与密度', chapters: ['第1节 质量', '第2节 密度', '第3节 测量液体和固体的密度', '第4节 密度的应用'] },
      ],
    },
    {
      volume: '八年级下册',
      gradeHint: '初二',
      units: [
        { unit: '第七章 力', chapters: ['第1节 力', '第2节 弹力', '第3节 重力'] },
        { unit: '第八章 运动和力', chapters: ['第1节 牛顿第一定律', '第2节 二力平衡', '第3节 摩擦力'] },
        { unit: '第九章 压强', chapters: ['第1节 压强', '第2节 液体的压强', '第3节 大气压强', '第4节 流体压强与流速的关系'] },
        { unit: '第十章 浮力', chapters: ['第1节 浮力', '第2节 阿基米德原理', '第3节 物体的浮沉条件及应用'] },
        { unit: '第十一章 功和机械能', chapters: ['第1节 功', '第2节 功率', '第3节 动能和势能', '第4节 机械能及其转化'] },
        { unit: '第十二章 简单机械', chapters: ['第1节 杠杆', '第2节 滑轮', '第3节 机械效率'] },
      ],
    },
    {
      volume: '九年级全一册',
      gradeHint: '初三',
      units: [
        { unit: '第十三章 内能', chapters: ['第1节 分子热运动', '第2节 内能', '第3节 比热容'] },
        { unit: '第十五章 电流和电路', chapters: ['第1节 两种电荷', '第2节 电流和电路', '第3节 串联和并联', '第4节 电流的测量'] },
        { unit: '第十六章 电压 电阻', chapters: ['第1节 电压', '第2节 串、并联电路中电压的规律', '第3节 电阻', '第4节 变阻器'] },
        { unit: '第十七章 欧姆定律', chapters: ['第1节 电流与电压、电阻的关系', '第2节 欧姆定律', '第3节 电阻的测量', '第4节 欧姆定律在串、并联电路中的应用'] },
        { unit: '第十八章 电功率', chapters: ['第1节 电能 电功', '第2节 电功率', '第3节 测量小灯泡的电功率', '第4节 焦耳定律'] },
        { unit: '第二十章 电与磁', chapters: ['第1节 磁现象 磁场', '第2节 电生磁', '第3节 电磁铁 电磁继电器', '第4节 电动机', '第5节 磁生电'] },
      ],
    },
  ],
  // ── 初中物理 · 沪科版 ──
  '初中物理::沪科': [
    {
      volume: '八年级全一册',
      gradeHint: '初二',
      units: [
        { unit: '第二章 运动的世界', chapters: ['第一节 动与静', '第二节 长度与时间的测量', '第三节 快与慢', '第四节 科学探究：速度的变化'] },
        { unit: '第四章 多彩的光', chapters: ['第一节 光的反射', '第二节 平面镜成像', '第三节 光的折射', '第五节 科学探究：凸透镜成像'] },
        { unit: '第七章 力与运动', chapters: ['第一节 科学探究：牛顿第一定律', '第二节 力的合成', '第三节 力的平衡'] },
        { unit: '第八章 压强', chapters: ['第一节 压力的作用效果', '第二节 科学探究：液体的压强', '第三节 空气的“力量”', '第四节 流体压强与流速的关系'] },
        { unit: '第九章 浮力', chapters: ['第一节 认识浮力', '第二节 阿基米德原理', '第三节 物体的浮与沉'] },
      ],
    },
    {
      volume: '九年级全一册',
      gradeHint: '初三',
      units: [
        { unit: '第十三章 内能与热机', chapters: ['第一节 物体的内能', '第二节 科学探究：物质的比热容', '第三节 内燃机'] },
        { unit: '第十五章 探究电路', chapters: ['第一节 电阻和变阻器', '第二节 科学探究：欧姆定律', '第三节 “伏安法”测电阻'] },
        { unit: '第十六章 电流做功与电功率', chapters: ['第一节 电流做功', '第二节 电流做功的快慢', '第三节 测量电功率', '第四节 科学探究：电流的热效应'] },
      ],
    },
  ],
  // ── 初中物理 · 苏科版 ──
  '初中物理::苏科': [
    {
      volume: '八年级下册',
      gradeHint: '初二',
      units: [
        { unit: '第八章 力', chapters: ['一、力 弹力', '二、重力 力的示意图', '三、摩擦力', '四、力的作用是相互的'] },
        { unit: '第九章 力与运动', chapters: ['一、二力平衡', '二、牛顿第一定律', '三、力与运动的关系'] },
        { unit: '第十章 压强和浮力', chapters: ['一、压强', '二、液体的压强', '三、气体的压强', '四、浮力', '五、物体的浮沉条件'] },
      ],
    },
  ],
  // ── 初中数学 · 人教版 ──
  '初中数学::人教': [
    {
      volume: '七年级上册',
      gradeHint: '初一',
      units: [
        { unit: '第一章 有理数', chapters: ['1.1 正数和负数', '1.2 有理数及其大小比较'] },
        { unit: '第二章 有理数的运算', chapters: ['2.1 有理数的加法与减法', '2.2 有理数的乘法与除法', '2.3 有理数的乘方'] },
        { unit: '第五章 一元一次方程', chapters: ['5.1 方程', '5.2 解一元一次方程', '5.3 实际问题与一元一次方程'] },
      ],
    },
    {
      volume: '八年级上册',
      gradeHint: '初二',
      units: [
        { unit: '第十一章 三角形', chapters: ['11.1 与三角形有关的线段', '11.2 与三角形有关的角', '11.3 多边形及其内角和'] },
        { unit: '第十二章 全等三角形', chapters: ['12.1 全等三角形', '12.2 三角形全等的判定', '12.3 角的平分线的性质'] },
        { unit: '第十四章 整式的乘法与因式分解', chapters: ['14.1 整式的乘法', '14.2 乘法公式', '14.3 因式分解'] },
      ],
    },
    {
      volume: '八年级下册',
      gradeHint: '初二',
      units: [
        { unit: '第十六章 二次根式', chapters: ['16.1 二次根式', '16.2 二次根式的乘除', '16.3 二次根式的加减'] },
        { unit: '第十七章 勾股定理', chapters: ['17.1 勾股定理', '17.2 勾股定理的逆定理'] },
        { unit: '第十八章 平行四边形', chapters: ['18.1 平行四边形', '18.2 特殊的平行四边形'] },
        { unit: '第十九章 一次函数', chapters: ['19.1 函数', '19.2 一次函数', '19.3 课题学习 选择方案'] },
      ],
    },
    {
      volume: '九年级上册',
      gradeHint: '初三',
      units: [
        { unit: '第二十一章 一元二次方程', chapters: ['21.1 一元二次方程', '21.2 解一元二次方程', '21.3 实际问题与一元二次方程'] },
        { unit: '第二十二章 二次函数', chapters: ['22.1 二次函数的图象和性质', '22.2 二次函数与一元二次方程', '22.3 实际问题与二次函数'] },
        { unit: '第二十四章 圆', chapters: ['24.1 圆的有关性质', '24.2 点和圆、直线和圆的位置关系', '24.4 弧长和扇形面积'] },
      ],
    },
  ],
  // ── 初中数学 · 北师大版 ──
  '初中数学::北师大': [
    {
      volume: '八年级上册',
      gradeHint: '初二',
      units: [
        { unit: '第一章 勾股定理', chapters: ['1 探索勾股定理', '2 一定是直角三角形吗', '3 勾股定理的应用'] },
        { unit: '第二章 实数', chapters: ['1 认识无理数', '2 平方根', '3 立方根', '7 二次根式'] },
        { unit: '第四章 一次函数', chapters: ['1 函数', '2 一次函数与正比例函数', '3 一次函数的图象', '4 一次函数的应用'] },
      ],
    },
    {
      volume: '九年级下册',
      gradeHint: '初三',
      units: [
        { unit: '第二章 二次函数', chapters: ['1 二次函数', '2 二次函数的图象与性质', '3 确定二次函数的表达式', '4 二次函数的应用'] },
        { unit: '第三章 圆', chapters: ['1 圆', '3 垂径定理', '4 圆周角和圆心角的关系', '6 直线和圆的位置关系'] },
      ],
    },
  ],
  // ── 小学数学 · 人教版 ──
  '小学数学::人教': [
    {
      volume: '三年级上册',
      gradeHint: '三年级',
      units: [
        { unit: '第一单元 时、分、秒', chapters: ['秒的认识', '经过时间的计算'] },
        { unit: '第七单元 长方形和正方形', chapters: ['四边形的认识', '周长的认识', '长方形和正方形的周长'] },
        { unit: '第八单元 分数的初步认识', chapters: ['几分之一', '几分之几', '分数的简单计算'] },
      ],
    },
    {
      volume: '四年级下册',
      gradeHint: '四年级',
      units: [
        { unit: '第一单元 四则运算', chapters: ['加、减法的意义和各部分间的关系', '乘、除法的意义和各部分间的关系', '括号（含括号的四则混合运算）', '租船问题（解决问题）'] },
        { unit: '第三单元 运算律', chapters: ['加法运算律', '乘法交换律和结合律', '乘法分配律'] },
        { unit: '第五单元 三角形', chapters: ['三角形的特性', '三角形的分类', '三角形的内角和'] },
      ],
    },
    {
      volume: '五年级上册',
      gradeHint: '五年级',
      units: [
        { unit: '第五单元 简易方程', chapters: ['用字母表示数', '方程的意义', '等式的性质', '解方程', '实际问题与方程'] },
        { unit: '第六单元 多边形的面积', chapters: ['平行四边形的面积', '三角形的面积', '梯形的面积', '组合图形的面积'] },
      ],
    },
    {
      volume: '六年级上册',
      gradeHint: '六年级',
      units: [
        { unit: '第一单元 分数乘法', chapters: ['分数乘整数', '分数乘分数', '解决问题'] },
        { unit: '第五单元 圆', chapters: ['圆的认识', '圆的周长', '圆的面积', '扇形'] },
      ],
    },
  ],
  // ── 高中物理 · 人教版 ──
  '高中物理::人教': [
    {
      volume: '必修第一册',
      gradeHint: '高一',
      units: [
        { unit: '第一章 运动的描述', chapters: ['1. 质点 参考系', '2. 时间 位移', '3. 位置变化快慢的描述——速度', '4. 速度变化快慢的描述——加速度'] },
        { unit: '第二章 匀变速直线运动的研究', chapters: ['1. 实验：探究小车速度随时间变化的规律', '2. 匀变速直线运动的速度与时间的关系', '3. 匀变速直线运动的位移与时间的关系', '4. 自由落体运动'] },
        { unit: '第三章 相互作用——力', chapters: ['1. 重力与弹力', '2. 摩擦力', '3. 牛顿第三定律', '4. 力的合成和分解', '5. 共点力的平衡'] },
        { unit: '第四章 运动和力的关系', chapters: ['1. 牛顿第一定律', '2. 实验：探究加速度与力、质量的关系', '3. 牛顿第二定律', '5. 牛顿运动定律的应用', '6. 超重和失重'] },
      ],
    },
    {
      volume: '必修第二册',
      gradeHint: '高一',
      units: [
        { unit: '第五章 抛体运动', chapters: ['1. 曲线运动', '2. 运动的合成与分解', '3. 实验：探究平抛运动的特点', '4. 抛体运动的规律'] },
        { unit: '第六章 圆周运动', chapters: ['1. 圆周运动', '2. 向心力', '3. 向心加速度', '4. 生活中的圆周运动'] },
        { unit: '第七章 万有引力与宇宙航行', chapters: ['1. 行星的运动', '2. 万有引力定律', '3. 万有引力理论的成就', '4. 宇宙航行'] },
        { unit: '第八章 机械能守恒定律', chapters: ['1. 功与功率', '2. 重力势能', '3. 动能和动能定理', '4. 机械能守恒定律'] },
      ],
    },
    {
      volume: '必修第三册',
      gradeHint: '高二',
      units: [
        { unit: '第九章 静电场及其应用', chapters: ['1. 电荷', '2. 库仑定律', '3. 电场 电场强度'] },
        { unit: '第十章 静电场中的能量', chapters: ['1. 电势能和电势', '2. 电势差', '3. 电势差与电场强度的关系', '4. 电容器的电容'] },
        { unit: '第十一章 电路及其应用', chapters: ['1. 电源和电流', '2. 导体的电阻', '4. 串联电路和并联电路'] },
        { unit: '第十二章 电能 能量守恒定律', chapters: ['1. 电路中的能量转化', '2. 闭合电路的欧姆定律'] },
      ],
    },
  ],
  // ── 高中数学 · 人教A版 ──
  '高中数学::人教A': [
    {
      volume: '必修第一册',
      gradeHint: '高一',
      units: [
        { unit: '第一章 集合与常用逻辑用语', chapters: ['1.1 集合的概念', '1.2 集合间的基本关系', '1.3 集合的基本运算', '1.4 充分条件与必要条件'] },
        { unit: '第三章 函数的概念与性质', chapters: ['3.1 函数的概念及其表示', '3.2 函数的基本性质（单调性与奇偶性）', '3.3 幂函数'] },
        { unit: '第四章 指数函数与对数函数', chapters: ['4.2 指数函数', '4.3 对数', '4.4 对数函数', '4.5 函数的应用（二）'] },
        { unit: '第五章 三角函数', chapters: ['5.1 任意角和弧度制', '5.2 三角函数的概念', '5.3 诱导公式', '5.4 三角函数的图象与性质'] },
      ],
    },
    {
      volume: '选择性必修第二册',
      gradeHint: '高二',
      units: [
        { unit: '第四章 数列', chapters: ['4.1 数列的概念', '4.2 等差数列', '4.3 等比数列'] },
        { unit: '第五章 一元函数的导数及其应用', chapters: ['5.1 导数的概念及其意义', '5.2 导数的运算', '5.3 导数在研究函数中的应用（单调性/极值/最值）'] },
      ],
    },
  ],
  // ── 初中化学 · 人教版 ──
  '初中化学::人教': [
    {
      volume: '九年级上册',
      gradeHint: '初三',
      units: [
        { unit: '第二单元 空气和氧气', chapters: ['课题1 我们周围的空气', '课题2 氧气', '课题3 制取氧气'] },
        { unit: '第三单元 物质构成的奥秘', chapters: ['课题1 分子和原子', '课题2 原子结构', '课题3 元素'] },
        { unit: '第五单元 化学反应的定量关系', chapters: ['课题1 质量守恒定律', '课题2 化学方程式'] },
        { unit: '第六单元 碳和碳的氧化物', chapters: ['课题1 碳单质的多样性', '课题2 碳的氧化物', '课题3 二氧化碳的实验室制取'] },
      ],
    },
    {
      volume: '九年级下册',
      gradeHint: '初三',
      units: [
        { unit: '第八单元 金属和金属材料', chapters: ['课题1 金属材料', '课题2 金属的化学性质', '课题3 金属资源的利用和保护'] },
        { unit: '第九单元 溶液', chapters: ['课题1 溶液及其应用', '课题2 溶解度', '课题3 溶质的质量分数'] },
        { unit: '第十单元 常见的酸、碱、盐', chapters: ['课题1 溶液的酸碱性', '课题2 常见的酸和碱', '课题3 常见的盐'] },
      ],
    },
  ],
  // ── 初中语文 · 统编版 ──
  '初中语文::统编': [
    {
      volume: '七年级上册',
      gradeHint: '初一',
      units: [
        { unit: '第一单元 四季美景', chapters: ['1 春（朱自清）', '2 济南的冬天（老舍）', '4 古代诗歌四首'] },
        { unit: '第二单元 至爱亲情', chapters: ['5 秋天的怀念（史铁生）', '6 散步（莫怀戚）', '8 《世说新语》二则'] },
        { unit: '第三单元 学习生活', chapters: ['9 从百草园到三味书屋', '11 《论语》十二章'] },
      ],
    },
    {
      volume: '八年级上册',
      gradeHint: '初二',
      units: [
        { unit: '第三单元 山川美景', chapters: ['10 三峡（郦道元）', '11 短文二篇', '13 唐诗五首'] },
        { unit: '第四单元 情感哲思', chapters: ['14 背影（朱自清）', '15 白杨礼赞（茅盾）'] },
        { unit: '第五单元 文明印迹', chapters: ['18 中国石拱桥', '19 苏州园林'] },
      ],
    },
  ],
  // ── 初中英语 · 人教版 ──
  '初中英语::人教': [
    {
      volume: '八年级上册',
      gradeHint: '初二',
      units: [
        { unit: 'Unit 1 Where did you go on vacation?', chapters: ['Section A (一般过去时与不定代词)', 'Section B (旅行日记读写)'] },
        { unit: 'Unit 3 I\'m more outgoing than my sister.', chapters: ['Section A (形容词/副词比较级)', 'Section B (交友观阅读与写作)'] },
        { unit: 'Unit 6 I\'m going to study computer science.', chapters: ['Section A (be going to 一般将来时)', 'Section B (新年决心阅读)'] },
      ],
    },
    {
      volume: '八年级下册',
      gradeHint: '初二',
      units: [
        { unit: 'Unit 1 What\'s the matter?', chapters: ['Section A (健康与急救情态动词 should)', 'Section B (阅读 Bus Driver and Passengers Save an Old Man)'] },
        { unit: 'Unit 5 What were you doing when the rainstorm came?', chapters: ['Section A (过去进行时 when/while)', 'Section B (难忘事件叙事写作)'] },
        { unit: 'Unit 8 Have you read Treasure Island yet?', chapters: ['Section A (现在完成时 already/yet)', 'Section B (乡村音乐语篇阅读)'] },
      ],
    },
  ],
  // ── 高中语文 · 统编版 ──
  '高中语文::统编': [
    {
      volume: '必修上册',
      gradeHint: '高一',
      units: [
        { unit: '第一单元 青春激扬', chapters: ['1 沁园春·长沙', '2 立在地球边上放号 / 红烛', '3 百合花 / 哦，香雪'] },
        { unit: '第六单元 学习之道', chapters: ['10 劝学（荀子） / 师说（韩愈）', '11 反对党八股', '12 拿来主义（鲁迅）'] },
        { unit: '第七单元 自然情怀', chapters: ['14 故都的秋 / 荷塘月色', '16 赤壁赋（苏轼） / 登泰山记'] },
      ],
    },
    {
      volume: '必修下册',
      gradeHint: '高一',
      units: [
        { unit: '第一单元 中华文明之光', chapters: ['1 子路、曾皙、冉有、公西华侍坐 / 齐桓晋文之事 / 庖丁解牛', '2 烛之武退秦师', '3 鸿门宴'] },
        { unit: '第八单元 责任与担当', chapters: ['15 谏太宗十思疏 / 答司马谏议书', '16 阿房宫赋 / 六国论'] },
      ],
    },
  ],
};

export function getVolumeNodesForTextbook(
  subject = '',
  version = '',
  stage?: K12Stage | '',
): readonly TextbookVolumeNode[] {
  const cleanSub = subject.trim();
  const cleanVer = version.trim();

  // Try exact subject + edition prefix match first
  for (const [key, nodes] of Object.entries(STRUCTURED_CHAPTER_TREE)) {
    const [subKey, edKey] = key.split('::');
    if (cleanSub && (cleanSub === subKey || cleanSub.includes(subKey) || subKey.includes(cleanSub))) {
      if (cleanVer && cleanVer.includes(edKey)) {
        return nodes;
      }
    }
  }

  // Fallback: match subject with any built-in volume structure (if same stage)
  for (const [key, nodes] of Object.entries(STRUCTURED_CHAPTER_TREE)) {
    const [subKey] = key.split('::');
    if (cleanSub && (cleanSub === subKey || subKey.includes(cleanSub))) {
      return nodes;
    }
  }

  // Generic stage volume list (without hardcoded chapters so user can freely enter chapter)
  const resolvedStage = stage || inferStageFromSubjectOrGrade(subject);
  const volNames = resolvedStage ? DEFAULT_VOLUMES_BY_STAGE[resolvedStage] : DEFAULT_VOLUMES_BY_STAGE['初中'];
  return volNames.map((v) => ({ volume: v, gradeHint: '', units: [] }));
}

export function normalizeBaseSubject(subject?: string | null): string {
  const s = (subject ?? '').trim();
  if (!s) return '';
  return s.replace(/^(?:小学|初中|高中)/, '').trim();
}

/**
 * Checks whether a requested (stage, subject) strictly matches a saved profile/preset.
 * Prevents an Elementary Grade 1 Math profile from ever leaking into a High School Math
 * lesson plan or Agent prompt!
 */
export function doesStageAndSubjectMatch(params: {
  requestedSubject?: string | null;
  requestedGrade?: string | null;
  profileSubject?: string | null;
  profileGrade?: string | null;
}): boolean {
  const reqBase = normalizeBaseSubject(params.requestedSubject);
  const profBase = normalizeBaseSubject(params.profileSubject);
  if (!reqBase || !profBase) return false;
  const subjectMatches =
    reqBase === profBase || reqBase.includes(profBase) || profBase.includes(reqBase);
  if (!subjectMatches) return false;

  const reqStage = inferStageFromSubjectOrGrade(
    params.requestedSubject ?? undefined,
    params.requestedGrade ?? undefined,
  );
  const profStage = inferStageFromSubjectOrGrade(
    params.profileSubject ?? undefined,
    params.profileGrade ?? undefined,
  );
  if (reqStage && profStage && reqStage !== profStage) {
    return false;
  }
  return true;
}

/**
 * Lightweight client/server heuristic that infers K12 stage & subject from a
 * free-form teacher prompt (e.g. "高中数学 三角函数" -> { stage: "高中", subject: "高中数学" }).
 */
export function inferStageAndSubjectFromPrompt(promptText?: string | null): {
  stage: K12Stage | null;
  subject: string | null;
} {
  const text = (promptText ?? '').trim();
  if (!text) return { stage: null, subject: null };

  let stage: K12Stage | null = null;
  if (/(?:高中|高一|高二|高三|高考|必修[一二三123]|选择性必修|选修|导数|圆锥曲线|三角函数|数列|复数|向量|电磁感应|动量守恒|有机化学)/.test(text)) {
    stage = '高中';
  } else if (/(?:初中|初一|初二|初三|七年级|八年级|九年级|中考|勾股定理|二次函数|浮力|压强|欧姆定律|阿基米德|酸碱盐)/.test(text)) {
    stage = '初中';
  } else if (/(?:小学|一年级|二年级|三年级|四年级|五年级|六年级|看图列式|以内加减|乘法口诀|拼音|识字)/.test(text)) {
    stage = '小学';
  }

  const baseSubjectKeywords: Array<[string, RegExp]> = [
    ['数学', /数学|函数|几何|方程|三角|数列|导数|圆锥|加减|乘除|分数|小数|概率|统计|向量|不等式/],
    ['物理', /物理|力学|电学|压强|浮力|欧姆|牛顿|受力|电路|光学|声学|电磁|动量|能量/],
    ['化学', /化学|元素|反应|氧化|还原|酸碱|二氧化碳|氧气|分子|原子|离子|溶液|有机/],
    ['语文', /语文|古诗|文言文|作文|阅读|散文|小说|识字|拼音|草船借箭|背影|岳阳楼/],
    ['英语', /英语|英文|English|单词|语法|时态|阅读理解|听力|口语/i],
    ['生物', /生物|细胞|遗传|基因|光合作用|呼吸作用|生态|神经调节/],
    ['地理', /地理|地图|气候|地形|洋流|板块|经纬|人口|城市化|中国地理|世界地理/],
    ['历史', /历史|朝代|战争|改革|洋务|辛亥|文艺复兴|工业革命|商鞅|汉唐/],
    ['政治', /政治|思想政治|哲学|经济生活|宪法|法治/],
    ['道德与法治', /道德与法治|道法|品德/],
    ['科学', /科学|实验探究|自然/],
  ];

  let baseSub: string | null = null;
  for (const [sub, re] of baseSubjectKeywords) {
    if (re.test(text)) {
      baseSub = sub;
      break;
    }
  }

  if (!baseSub) return { stage, subject: null };
  const resolvedStage: K12Stage = stage ?? '初中';
  const candidates = SUBJECTS_BY_STAGE[resolvedStage];
  const matched =
    candidates.find((c) => normalizeBaseSubject(c) === baseSub) ??
    candidates.find((c) => c.includes(baseSub)) ??
    null;

  return { stage, subject: matched };
}

export function normalizeTextbookVersion(version?: string | null): string {
  const clean = (version ?? '').trim();
  return clean || UNIVERSAL_TEXTBOOK;
}

export function formatTextbookFullLabel(sel: {
  textbookVersion?: string;
  textbookVolume?: string;
  textbookChapter?: string;
}): string {
  const version = normalizeTextbookVersion(sel.textbookVersion);
  const parts = [version, sel.textbookVolume?.trim(), sel.textbookChapter?.trim()].filter(Boolean);
  return parts.join(' · ');
}

export function formatTextbookShortBadge(sel: {
  textbookVersion?: string;
  textbookVolume?: string;
}): string {
  const version = normalizeTextbookVersion(sel.textbookVersion);
  const shortVer = version.replace(/（[^）]*）/g, '').trim() || version;
  const vol = sel.textbookVolume?.trim();
  return vol ? `${shortVer} · ${vol}` : shortVer;
}

/**
 * Unified 5-dimension pedagogical prompt block shared by:
 * 1) Lesson Plan AI generator (ark-lesson-generator.ts)
 * 2) Cross-edition Lesson Plan Adaptation (adapt-textbook)
 * 3) Chat Agent Runner (runner.ts)
 */
export function buildTextbookPedagogyPrompt(sel: {
  textbookVersion?: string;
  textbookVolume?: string;
  textbookChapter?: string;
  subject?: string;
  gradeLevel?: string;
}): string {
  const version = normalizeTextbookVersion(sel.textbookVersion);
  const volume = sel.textbookVolume?.trim() || '';
  const chapter = sel.textbookChapter?.trim() || '';
  const fullLabel = formatTextbookFullLabel({
    textbookVersion: version,
    textbookVolume: volume,
    textbookChapter: chapter,
  });

  const rule = findEditionPedagogyRule(version);
  const isUniversal = version === UNIVERSAL_TEXTBOOK;

  const lines = [
    `## 指定教材版本与教学边界约束（必须严格遵循）`,
    `- **指定教材**：${fullLabel}`,
    isUniversal
      ? `- **版本定位**：按 2022 义务教育 / 普通高中最新国家课程标准通用要求组织教学，采用全国最具代表性的通用实验与情境，不绑定特定地方版本冷门栏目。`
      : rule
        ? [
            `- **该版教材核心特征**：${rule.highlights}`,
            `- **栏目与板书例题风格**：${rule.columnStyle}`,
            `- **导入情境与经典实验**：${rule.experimentalOrCaseStyle}`,
            `- **符号术语与前置边界**：${rule.notationOrTermNote}`,
          ].join('\n')
        : `- **版本适配要求**：严格贴合「${version}」新版教材的章节编排顺序、演示实验、例题梯度与术语符号习惯，禁止混用其他版本教材的特有实验或编排。`,
    `- **五大强制落地维度**：`,
    `  1. **导入情境与经典实验**：贴合「${version}」本课经典导入与演示实验/器材/生活案例，绝不串版本。`,
    `  2. **知识边界与不超纲**：严格遵循${volume ? `「${volume}」` : '当前学段册次'}的已学前置知识，绝不提前引入学生尚未学过的公式、定理或超纲推导。`,
    `  3. **公式符号与术语习惯**：概念定义、物理/数学符号、单位写法与教材原文保持一致。`,
    `  4. **板书与随堂例题风格**：贴合本版教材的栏目节奏与例题/课后练习风格。`,
    `  5. **显式标注**：教案元数据与课件封面副标题均明确注明「${fullLabel}」。`,
  ];

  return lines.join('\n');
}
