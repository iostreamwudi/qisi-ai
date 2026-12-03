import 'server-only';

import { Pool } from 'pg';
import { nanoid } from 'nanoid';
import {
  LessonCustomBlock,
  LessonDifferentiation,
  LessonPlanDraft,
  LessonPlanRecord,
  LessonStage,
  LessonSubskill,
} from './lesson-prep-types';
import { normalizeTextbookVersion } from './textbook-catalog';

export const PUBLIC_SEED_OWNER = '__public_seed__';

const globalForQisiPg = globalThis as typeof globalThis & {
  __qisiLessonPool?: Pool;
  __qisiLessonSchemaReady?: Promise<void>;
};

function getPool(): Pool {
  if (!globalForQisiPg.__qisiLessonPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is not configured for Qisi AI Lesson Prep.');
    }
    globalForQisiPg.__qisiLessonPool = new Pool({
      connectionString,
      max: 6,
      idleTimeoutMillis: 30_000,
    });
  }
  return globalForQisiPg.__qisiLessonPool;
}

const SEED_PLANS: readonly LessonPlanDraft[] = [
  {
    title: '牛顿第二定律与斜面上物体的受力分析',
    subject: '高中物理',
    gradeLevel: '高一上学期',
    durationMins: 45,
    sourceMaterial: '人教版高中物理必修一第四章：牛顿第二定律、正交分解法与斜面动力学模型',
    learningObjectives: [
      '能独立画出粗糙斜面上静止、下滑与上滑三种状态下的完整受力分析图，准确区分重力分力与“下滑力”。',
      '能运用正交分解法沿斜面与垂直斜面建立坐标系，列出 $F_{\\text{合}} = ma$ 的分量方程并求解加速度。',
      '能结合动摩擦因数 $\\mu$ 与倾角 $\\theta$ 判断物体运动趋势，解释静摩擦力方向反转的临界条件。',
    ],
    subskills: [
      {
        id: 'sk-1',
        name: '受力隔离与“下滑力”迷思破除',
        difficulty: '基础',
        coreConcept: '斜面上物体受重力 $mg$、支持力 $N$ 与摩擦力 $f$，沿斜面向下的 $mg\\sin\\theta$ 是重力的效果分力而非独立施力物体。',
        commonMisconception: '学生在受力图中同时画出重力 $mg$ 和额外的“下滑力”，导致正交分解重复计算。',
        hingeQuestion: '如果说“下滑力”是一个真实存在的独立力，请你指出它的施力物体是谁？',
      },
      {
        id: 'sk-2',
        name: '沿斜面正交分解坐标系的建立',
        difficulty: '基础',
        coreConcept: '以加速度方向为 $x$ 轴、垂直斜面为 $y$ 轴，使垂直方向合力为零（$N = mg\\cos\\theta$），大幅简化联立方程。',
        commonMisconception: '误以为支持力永远等于重力 $N = mg$，或在倾角 $\\theta$ 位置判断时混淆 $\\sin\\theta$ 与 $\\cos\\theta$。',
        hingeQuestion: '当斜面倾角 $\\theta$ 逐渐趋近 $90^\\circ$（变成竖直墙面）时，你的公式给出的支持力 $N$ 应该是趋近 $0$ 还是趋近 $mg$？',
      },
      {
        id: 'sk-3',
        name: '动/静摩擦力方向与运动趋势判定',
        difficulty: '进阶',
        coreConcept: '滑动摩擦力 $f = \\mu N$ 始终与相对运动方向相反；静摩擦力大小由平衡方程决定，方向与相对运动趋势相反。',
        commonMisconception: '把物体“沿斜面向上冲”时的摩擦力也错画成沿斜面向上，或直接对静止物体套用 $f = \\mu mg\\cos\\theta$。',
        hingeQuestion: '一滑块以初速度 $v_0$ 冲上粗糙斜面，上滑减速与下滑加速两个阶段，它的加速度大小一样吗？为什么？',
      },
      {
        id: 'sk-4',
        name: '动力学方程与运动学图像综合建模',
        difficulty: '拓展',
        coreConcept: '由 $a_{\\text{上}} = g(\\sin\\theta + \\mu\\cos\\theta)$ 与 $a_{\\text{下}} = g(\\sin\\theta - \\mu\\cos\\theta)$ 推导往返运动的 $v\\text{-}t$ 图像斜率差异。',
        commonMisconception: '画出对称的 $v\\text{-}t$ 折线图，忽略上滑与下滑合力不同导致的加速度与时间不对称。',
        hingeQuestion: '若滑块冲上斜面后再滑回底端，回到起点时的速度大小会等于初速度 $v_0$ 吗？从加速度与时间角度如何验证？',
      },
    ],
    lessonStages: [
      {
        stage: '情境导入与认知冲突',
        duration: '7 分钟',
        teacherAction: '展示机场行李滑槽与滑雪道坡度视频，抛出问题：为什么同一块木块在不同倾角斜面上，有的静止不动，有的加速下滑？',
        studentActivity: '在草稿纸上独立绘制斜面上滑块的受力示意图并举牌展示，对比同伴画出的“3 个力 vs 4 个力”分歧。',
        keyQuestion: '画了 4 个力的同学，第 4 个“下滑力”是由谁施加给木块的？',
      },
      {
        stage: '坐标系建构与公式推导',
        duration: '14 分钟',
        teacherAction: '引导比较“水平-竖直建系”与“沿斜面-垂直斜面建系”的计算量，用极限法（$\\theta \\to 0^\\circ$ 与 $\\theta \\to 90^\\circ$）检验 $\\sin\\theta$ / $\\cos\\theta$。',
        studentActivity: '分组推导无摩擦斜面加速度 $a = g\\sin\\theta$ 与粗糙斜面加速度 $a = g(\\sin\\theta - \\mu\\cos\\theta)$。',
        keyQuestion: '如果把斜面放在电梯里整体加速上升，$N = mg\\cos\\theta$ 还成立吗？',
      },
      {
        stage: '变式进阶与错因思辨',
        duration: '16 分钟',
        teacherAction: '给出“初速度 $v_0$ 上冲粗糙斜面”典例，不给完整解答，仅依次展示三份典型错解请学生当“阅卷官”找错因。',
        studentActivity: '讨论并修正摩擦力方向，对比上滑与下滑阶段加速度表达式，手绘对应 $v\\text{-}t$ 图像。',
        keyQuestion: '当物体到达最高点速度瞬间为 $0$ 时，它一定会滑下来吗？需要满足什么条件？',
      },
      {
        stage: '分层迁移与反思总结',
        duration: '8 分钟',
        teacherAction: '发布三层差异化闯关任务，组织学生提炼“一画二建三列四检”斜面受力解题检查清单。',
        studentActivity: '完成对应层级 1 道精练题，并用一句话写下自己本节课避开的最大易错点。',
        keyQuestion: '下次遇到斜面题，哪一步的“极限检验”最能帮你秒查正弦余弦有没有写反？',
      },
    ],
    differentiation: {
      foundation: {
        target: '受力分析常漏画或多画力、三角函数分量易混淆的学生',
        scaffold: '提供“施力物体核对表”（重力→地球、支持力→斜面、摩擦力→斜面）+ 倾角几何相似三角形标注卡。',
        task: '完成光滑斜面下滑与粗糙斜面匀速下滑两道基础受力分解与方程列写题。',
      },
      standard: {
        target: '能写出基本方程但在摩擦力方向切换与多过程衔接处易失误的学生',
        scaffold: '提供“上滑/最高点/下滑”三阶段受力对比空白矩阵，引导自主填入合力方向与加速度大小。',
        task: '求解滑块以 $v_0 = 6\\,\\text{m/s}$ 冲上倾角 $37^\\circ$、$\\mu = 0.5$ 斜面的最大位移与返回底端时间。',
      },
      advanced: {
        target: '常规斜面模型已熟练，需提升临界讨论与整体隔离综合能力的学生',
        scaffold: '撤去建系提示，开放引入水平推力 $F$ 或活动斜面体，引导进行参数临界区间讨论。',
        task: '探究用水平力 $F$ 推斜面上的物块使其保持静止时，$F$ 的最小与最大取值范围（含自锁条件讨论）。',
      },
    },
    socraticGuidelines:
      '1. 当学生出现“下滑力”或“支持力等于重力”错误时，绝不直接说出正确答案，先追问施力物体或用 $\\theta=0^\\circ / 90^\\circ$ 极端情况引导其自己发现矛盾。\n2. 每次只推进一个认知小步：先确认受力个数 → 再确认坐标轴方向 → 再确认正负号与方程。\n3. 学生卡壳超过 2 轮时，提供生活直觉类比（如手扶竖直墙面感受推力）或半步脚手架提示，确保由学生亲口补全最终推导。',
  },
  {
    title: '议论文核心论点提炼与“让步反驳”逻辑链',
    subject: '高中语文',
    gradeLevel: '高二',
    durationMins: 45,
    sourceMaterial: '新课标任务群“思辨性阅读与表达”：复杂材料审题立意、核心论点锚定与让步转折论证结构',
    learningObjectives: [
      '能从二元对立或多元情境作文材料中提炼出具备明确立场、限定范围与因果指向的核心论点。',
      '能辨析“假让步（自打嘴巴）”与“真让步（以退为进）”，掌握“诚然……然而……究其根本……”三步让步反驳句式。',
      '能对一段扁平的“例子堆砌型”议论文段落进行升格改写，使其呈现出层层递进的思辨纵深。',
    ],
    subskills: [
      {
        id: 'sk-cn-1',
        name: '审题抓矛盾与论点聚焦',
        difficulty: '基础',
        coreConcept: '好论点不是泛泛的价值口号，而是回答“在什么边界条件下、为什么 A 比 B 更根本”的精准判断。',
        commonMisconception: '把论点写成“我们要努力创新”“科技是一把双刃剑”这类正确但毫无锋芒的空话。',
        hingeQuestion: '如果把你写的中心论点反过来说，有人会认真反驳你吗？如果没人会反驳，它还算一个有价值的论点吗？',
      },
      {
        id: 'sk-cn-2',
        name: '预判反方最强理由（稻草人谬误规避）',
        difficulty: '进阶',
        coreConcept: '让步段必须直面反方最有说服力的合理诉求，而非捏造一个愚蠢的假想敌。',
        commonMisconception: '让步时只轻飘飘说“虽然有人认为效率重要，但那都是短视的”，显得武断傲慢。',
        hingeQuestion: '假设你现在是反方辩手，你会举出哪个最难被驳倒的现实理由来支持你的立场？',
      },
      {
        id: 'sk-cn-3',
        name: '“诚然—然而—根源”转折闭环构建',
        difficulty: '进阶',
        coreConcept: '先承认反方在局部/短期内的成立条件，再指出忽略关键变量后的反噬后果，最终抬升到更高维度的评判标准。',
        commonMisconception: '让步篇幅过长且情感倾向失控，转折词“但是”之后力度不足，导致整段读起来像在替反方辩护。',
        hingeQuestion: '反方说的在什么具体场景下是对的？一旦超出哪个边界，这个优势就会反过来变成危机？',
      },
      {
        id: 'sk-cn-4',
        name: '论据嵌入与去“事例堆砌”改写',
        difficulty: '拓展',
        coreConcept: '论据只截取与逻辑转折点严丝合缝的“切面”，紧跟因果剖析而非复述人物生平。',
        commonMisconception: '一段 200 字里 160 字在讲爱迪生或马斯克的故事，最后硬贴一句“由此可见……”。',
        hingeQuestion: '如果把这段里的事例删掉一半叙述，只保留哪 20 个字就能最精准地撑起你的转折逻辑？',
      },
    ],
    lessonStages: [
      {
        stage: '病文诊断与痛点唤醒',
        duration: '8 分钟',
        teacherAction: '呈现两段同题（“AI 时代是否还需要深度背诵与慢思考”）的学生片段：一段是绝对化排比，一段带克制让步。',
        studentActivity: '匿名投票选出更有说服力的段落，并圈出“让你感到被冒犯或觉得太武断”的句子。',
        keyQuestion: '为什么 A 段语气很强烈，反而让你忍不住想抬杠？',
      },
      {
        stage: '“真让步”三步模型拆解',
        duration: '14 分钟',
        teacherAction: '用“承认局部合理 → 揭示前提失灵 → 重建高维标准”拆解范文，对比“稻草人让步”反例。',
        studentActivity: '围绕本节课议题，同桌互扮正反方，各写出 1 条对方最硬核的理由与边界漏洞。',
        keyQuestion: '怎样在承认对方有道理的同时，不让读者觉得你立场动摇了？',
      },
      {
        stage: '现场升格工作坊',
        duration: '15 分钟',
        teacherAction: '投放一段 150 字“观点+例子”扁平段落，巡堂捕捉典型改写句，投影做即时互评。',
        studentActivity: '限时 8 分钟将病段改写为包含清晰让步反驳链的思辨段落，并用红笔标出转折支点词。',
        keyQuestion: '你写的“然而”后面，是简单否定了前面，还是点出了一个更深层的因果机制？',
      },
      {
        stage: '自检清单与迁移收束',
        duration: '8 分钟',
        teacherAction: '总结“让步占比不超 30%、直面最强反论、转折直指前提”三条黄金准绳。',
        studentActivity: '用自检三问复核自己刚完成的段落并完成终稿微调。',
        keyQuestion: '下次考场时间紧张时，你会把“让步反驳段”放在全文哪个位置最提分？',
      },
    ],
    differentiation: {
      foundation: {
        target: '议论文常流于喊口号、不会展开反面思考的学生',
        scaffold: '提供“诚然，在____情境下，____确实有助于____；然而，一旦忽略了____，便会陷入____”句式模板。',
        task: '任选“效率与专注”或“标准答案与独立思考”，写出一段 180 字以上的让步反驳段。',
      },
      standard: {
        target: '已有基本论证意识，但让步与转折衔接生硬、举例偏长的学生',
        scaffold: '提供“让步字数≤30% + 因果追问词库（究其根源/殊不知/倘若脱离了）”精修卡。',
        task: '将课堂病文升格为结构严密的 220 字主体段，并精准嵌入 1 个压缩至 40 字以内的现实案例。',
      },
      advanced: {
        target: '语言流畅但立意易停留在二元表层的拔尖学生',
        scaffold: '撤除模板，挑战“辩证综合”——在反驳后提出兼顾双方核心价值的第三条路径。',
        task: '针对“算法推荐让信息更高效还是更狭隘”撰写一段兼具让步、反驳与建设性升华的 300 字高分范段。',
      },
    },
    socraticGuidelines:
      '1. 绝不直接替学生代写整段范文；当学生写出空泛口号时，扮演温和但犀利的“反方读者”提出一个具体反例，促使其主动收窄并打磨论点。\n2. 每次只聚焦一个逻辑断点（如“让步对象太弱”或“转折没打在前提上”），通过对比提问让学生自己改出下一版。\n3. 肯定学生每一次更精准的限定词与因果推演，鼓励用自己的语言而非套话完成思辨。',
  },
];

async function ensureSchema(): Promise<void> {
  if (!globalForQisiPg.__qisiLessonSchemaReady) {
    globalForQisiPg.__qisiLessonSchemaReady = (async () => {
      const pool = getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS qisi_lesson_plans (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          subject TEXT NOT NULL,
          grade_level TEXT NOT NULL,
          duration_mins INTEGER NOT NULL DEFAULT 45,
          source_material TEXT NOT NULL DEFAULT '',
          learning_objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
          subskills JSONB NOT NULL DEFAULT '[]'::jsonb,
          lesson_stages JSONB NOT NULL DEFAULT '[]'::jsonb,
          differentiation JSONB NOT NULL DEFAULT '{}'::jsonb,
          socratic_guidelines TEXT NOT NULL DEFAULT '',
          custom_blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE qisi_lesson_plans
          ADD COLUMN IF NOT EXISTS custom_blocks JSONB NOT NULL DEFAULT '[]'::jsonb;
        ALTER TABLE qisi_lesson_plans
          ADD COLUMN IF NOT EXISTS owner_id TEXT NOT NULL DEFAULT '__public_seed__';
        ALTER TABLE qisi_lesson_plans
          ADD COLUMN IF NOT EXISTS linked_session_id TEXT NOT NULL DEFAULT '';
        ALTER TABLE qisi_lesson_plans
          ADD COLUMN IF NOT EXISTS linked_stage_id TEXT NOT NULL DEFAULT '';
        ALTER TABLE qisi_lesson_plans
          ADD COLUMN IF NOT EXISTS textbook_version TEXT NOT NULL DEFAULT '';
        ALTER TABLE qisi_lesson_plans
          ADD COLUMN IF NOT EXISTS textbook_volume TEXT NOT NULL DEFAULT '';
        ALTER TABLE qisi_lesson_plans
          ADD COLUMN IF NOT EXISTS textbook_chapter TEXT NOT NULL DEFAULT '';
        CREATE INDEX IF NOT EXISTS idx_qisi_lesson_plans_owner
          ON qisi_lesson_plans (owner_id, updated_at DESC);
      `);
      const countRes = await pool.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM qisi_lesson_plans',
      );
      const count = Number(countRes.rows[0]?.count ?? '0');
      if (count === 0) {
        for (const seed of SEED_PLANS) {
          const id = `lp_${nanoid(10)}`;
          await pool.query(
            `INSERT INTO qisi_lesson_plans (
              id, title, subject, grade_level, duration_mins, source_material,
              learning_objectives, subskills, lesson_stages, differentiation, socratic_guidelines
            ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb, $11)`,
            [
              id,
              seed.title,
              seed.subject,
              seed.gradeLevel,
              seed.durationMins,
              seed.sourceMaterial ?? '',
              JSON.stringify(seed.learningObjectives),
              JSON.stringify(seed.subskills),
              JSON.stringify(seed.lessonStages),
              JSON.stringify(seed.differentiation),
              seed.socraticGuidelines,
            ],
          );
        }
      }
    })().catch((err) => {
      globalForQisiPg.__qisiLessonSchemaReady = undefined;
      throw err;
    });
  }
  return globalForQisiPg.__qisiLessonSchemaReady;
}

interface DbRow {
  id: string;
  title: string;
  subject: string;
  grade_level: string;
  duration_mins: number;
  source_material: string;
  learning_objectives: readonly string[];
  subskills: readonly LessonSubskill[];
  lesson_stages: readonly LessonStage[];
  differentiation: LessonDifferentiation;
  socratic_guidelines: string;
  custom_blocks?: LessonCustomBlock[] | null;
  owner_id?: string | null;
  linked_session_id?: string | null;
  linked_stage_id?: string | null;
  textbook_version?: string | null;
  textbook_volume?: string | null;
  textbook_chapter?: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapRow(row: DbRow): LessonPlanRecord {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    gradeLevel: row.grade_level,
    durationMins: row.duration_mins,
    textbookVersion: normalizeTextbookVersion(row.textbook_version),
    textbookVolume: (row.textbook_volume ?? '').trim(),
    textbookChapter: (row.textbook_chapter ?? '').trim(),
    sourceMaterial: row.source_material ?? '',
    learningObjectives: Array.isArray(row.learning_objectives) ? row.learning_objectives : [],
    subskills: Array.isArray(row.subskills) ? row.subskills : [],
    lessonStages: Array.isArray(row.lesson_stages) ? row.lesson_stages : [],
    differentiation: row.differentiation,
    socraticGuidelines: row.socratic_guidelines ?? '',
    customBlocks: Array.isArray(row.custom_blocks) ? row.custom_blocks : [],
    ownerId: row.owner_id ?? PUBLIC_SEED_OWNER,
    isTemplate: (row.owner_id ?? PUBLIC_SEED_OWNER) === PUBLIC_SEED_OWNER,
    linkedSessionId: row.linked_session_id ?? '',
    linkedStageId: row.linked_stage_id ?? '',
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function listLessonPlans(ownerId?: string): Promise<LessonPlanRecord[]> {
  await ensureSchema();
  const pool = getPool();
  if (ownerId) {
    const res = await pool.query<DbRow>(
      `SELECT * FROM qisi_lesson_plans
       WHERE owner_id = $1 OR owner_id = $2
       ORDER BY (owner_id = $1) DESC, updated_at DESC, created_at DESC
       LIMIT 100`,
      [ownerId, PUBLIC_SEED_OWNER],
    );
    return res.rows.map(mapRow);
  }
  const res = await pool.query<DbRow>(
    `SELECT * FROM qisi_lesson_plans WHERE owner_id = $1 ORDER BY updated_at DESC, created_at DESC LIMIT 100`,
    [PUBLIC_SEED_OWNER],
  );
  return res.rows.map(mapRow);
}

export async function getLessonPlanById(
  id: string,
  ownerId?: string,
): Promise<LessonPlanRecord | null> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<DbRow>('SELECT * FROM qisi_lesson_plans WHERE id = $1', [id]);
  const row = res.rows[0];
  if (!row) return null;
  const rowOwner = row.owner_id ?? PUBLIC_SEED_OWNER;
  if (ownerId && rowOwner !== ownerId && rowOwner !== PUBLIC_SEED_OWNER) {
    return null;
  }
  return mapRow(row);
}

export async function createLessonPlan(
  draft: LessonPlanDraft,
  ownerId = PUBLIC_SEED_OWNER,
): Promise<LessonPlanRecord> {
  await ensureSchema();
  const pool = getPool();
  const id = `lp_${nanoid(10)}`;
  const res = await pool.query<DbRow>(
    `INSERT INTO qisi_lesson_plans (
      id, title, subject, grade_level, duration_mins, source_material,
      learning_objectives, subskills, lesson_stages, differentiation, socratic_guidelines,
      custom_blocks, owner_id, linked_session_id, linked_stage_id,
      textbook_version, textbook_volume, textbook_chapter
    ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb, $11, $12::jsonb, $13, $14, $15, $16, $17, $18)
    RETURNING *`,
    [
      id,
      draft.title,
      draft.subject,
      draft.gradeLevel,
      draft.durationMins,
      draft.sourceMaterial ?? '',
      JSON.stringify(draft.learningObjectives),
      JSON.stringify(draft.subskills),
      JSON.stringify(draft.lessonStages),
      JSON.stringify(draft.differentiation),
      draft.socraticGuidelines,
      JSON.stringify(draft.customBlocks ?? []),
      ownerId,
      draft.linkedSessionId ?? '',
      draft.linkedStageId ?? '',
      normalizeTextbookVersion(draft.textbookVersion),
      (draft.textbookVolume ?? '').trim(),
      (draft.textbookChapter ?? '').trim(),
    ],
  );
  return mapRow(res.rows[0]);
}

export async function updateLessonPlan(
  id: string,
  patch: Partial<LessonPlanDraft>,
  ownerId?: string,
): Promise<{ plan: LessonPlanRecord; forked: boolean } | 'not_found' | 'forbidden'> {
  await ensureSchema();
  const pool = getPool();
  const existingRes = await pool.query<DbRow>('SELECT * FROM qisi_lesson_plans WHERE id = $1', [id]);
  const row = existingRes.rows[0];
  if (!row) return 'not_found';
  const existing = mapRow(row);
  const rowOwner = row.owner_id ?? PUBLIC_SEED_OWNER;

  // Built-in public seed template: fork into a private copy owned by this teacher!
  if (ownerId && rowOwner === PUBLIC_SEED_OWNER) {
    const merged: LessonPlanDraft = {
      title: patch.title ?? existing.title,
      subject: patch.subject ?? existing.subject,
      gradeLevel: patch.gradeLevel ?? existing.gradeLevel,
      durationMins: patch.durationMins ?? existing.durationMins,
      textbookVersion:
        patch.textbookVersion !== undefined
          ? normalizeTextbookVersion(patch.textbookVersion)
          : existing.textbookVersion,
      textbookVolume:
        patch.textbookVolume !== undefined ? patch.textbookVolume : existing.textbookVolume,
      textbookChapter:
        patch.textbookChapter !== undefined ? patch.textbookChapter : existing.textbookChapter,
      sourceMaterial: patch.sourceMaterial ?? existing.sourceMaterial,
      learningObjectives: patch.learningObjectives ?? existing.learningObjectives,
      subskills: patch.subskills ?? existing.subskills,
      lessonStages: patch.lessonStages ?? existing.lessonStages,
      differentiation: patch.differentiation ?? existing.differentiation,
      socraticGuidelines: patch.socraticGuidelines ?? existing.socraticGuidelines,
      customBlocks: patch.customBlocks ?? existing.customBlocks ?? [],
      linkedSessionId: patch.linkedSessionId ?? existing.linkedSessionId ?? '',
      linkedStageId: patch.linkedStageId ?? existing.linkedStageId ?? '',
    };
    const forked = await createLessonPlan(merged, ownerId);
    return { plan: forked, forked: true };
  }

  if (ownerId && rowOwner !== ownerId) {
    return 'forbidden';
  }

  const res = await pool.query<DbRow>(
    `UPDATE qisi_lesson_plans SET
      title = $2,
      subject = $3,
      grade_level = $4,
      duration_mins = $5,
      source_material = $6,
      learning_objectives = $7::jsonb,
      subskills = $8::jsonb,
      lesson_stages = $9::jsonb,
      differentiation = $10::jsonb,
      socratic_guidelines = $11,
      custom_blocks = $12::jsonb,
      linked_session_id = $13,
      linked_stage_id = $14,
      textbook_version = $15,
      textbook_volume = $16,
      textbook_chapter = $17,
      updated_at = NOW()
    WHERE id = $1
    RETURNING *`,
    [
      id,
      patch.title ?? existing.title,
      patch.subject ?? existing.subject,
      patch.gradeLevel ?? existing.gradeLevel,
      patch.durationMins ?? existing.durationMins,
      patch.sourceMaterial ?? existing.sourceMaterial,
      JSON.stringify(patch.learningObjectives ?? existing.learningObjectives),
      JSON.stringify(patch.subskills ?? existing.subskills),
      JSON.stringify(patch.lessonStages ?? existing.lessonStages),
      JSON.stringify(patch.differentiation ?? existing.differentiation),
      patch.socraticGuidelines ?? existing.socraticGuidelines,
      JSON.stringify(patch.customBlocks ?? existing.customBlocks ?? []),
      patch.linkedSessionId ?? existing.linkedSessionId ?? '',
      patch.linkedStageId ?? existing.linkedStageId ?? '',
      patch.textbookVersion !== undefined
        ? normalizeTextbookVersion(patch.textbookVersion)
        : normalizeTextbookVersion(existing.textbookVersion),
      (patch.textbookVolume !== undefined ? patch.textbookVolume : existing.textbookVolume ?? '').trim(),
      (patch.textbookChapter !== undefined ? patch.textbookChapter : existing.textbookChapter ?? '').trim(),
    ],
  );
  return res.rows[0] ? { plan: mapRow(res.rows[0]), forked: false } : 'not_found';
}

export async function deleteLessonPlan(
  id: string,
  ownerId?: string,
): Promise<'deleted' | 'not_found' | 'forbidden_template' | 'forbidden'> {
  await ensureSchema();
  const pool = getPool();
  const existingRes = await pool.query<DbRow>('SELECT owner_id FROM qisi_lesson_plans WHERE id = $1', [id]);
  const row = existingRes.rows[0];
  if (!row) return 'not_found';
  const rowOwner = row.owner_id ?? PUBLIC_SEED_OWNER;
  if (rowOwner === PUBLIC_SEED_OWNER) return 'forbidden_template';
  if (ownerId && rowOwner !== ownerId) return 'forbidden';
  const res = await pool.query('DELETE FROM qisi_lesson_plans WHERE id = $1', [id]);
  return (res.rowCount ?? 0) > 0 ? 'deleted' : 'not_found';
}
