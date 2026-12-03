<div align="center">
  <img src="./assets/logo-horizontal.png" alt="Qisi AI" height="58" />

  <h1>Qisi AI — K12 教师智能备课与课件创作 Agent</h1>

  <p>
    <strong>面向国内 K12 真实教学场景的纯单师 AI 备课工作台</strong><br />
    打通「对话备课 → 我的教案 → 我的课件 → 授课演示与标准导出」全链路闭环
  </p>

  <p>
    <a href="http://iamwudi.ltd/">
      <img src="https://img.shields.io/badge/Live_Demo-iamwudi.ltd-0e7490?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
    </a>
    <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/React-19-149eca?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5" />
    <img src="https://img.shields.io/badge/PostgreSQL-16-336791?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
    <a href="./LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge" alt="MIT License" />
    </a>
  </p>

  <p>
    <a href="#-界面一览">界面一览</a> •
    <a href="#-为什么做-qisi-ai">设计理念</a> •
    <a href="#-核心能力">核心能力</a> •
    <a href="#-系统架构与全流程">系统架构</a> •
    <a href="#-agent-工具与-k12-技能矩阵">工具与技能</a> •
    <a href="#-快速开始">快速开始</a> •
    <a href="#-路线图">路线图</a>
  </p>
</div>

---

> **在线体验地址**：[http://iamwudi.ltd/](http://iamwudi.ltd/)（无需注册，开箱体验对话生成教案、教材智能追问、模块化精修、Word/PPTX 导出与同课异构重构）

## 📸 界面一览

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. 教学创作台首页（AI 对话备课 + 教材胶囊 + 我的教案）</strong><br />
      <sub>支持多套授课档案一键切换、级联选教材到具体章节、快捷课型场景与教案沉淀入口</sub><br /><br />
      <img src="./assets/screenshots/home-workspace.png" alt="Qisi AI 教学创作台首页" />
    </td>
    <td width="50%" valign="top">
      <strong>2. 「我的教案」结构化工作台（组件精修 + Word 导出 + 同课异构）</strong><br />
      <sub>学习目标、子技能迷思诊断、课堂节拍、7 类教学控件拖拽增删改与一键转课件</sub><br /><br />
      <img src="./assets/screenshots/my-lesson-plans.png" alt="Qisi AI 我的教案工作台" />
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <strong>3. 授课演示与 AI 副驾驶（清爽 K12 课件 + 底部常驻逐字授课稿 + 课件精修）</strong><br />
      <sub>纯单师授课体验：零多余虚拟角色与语音干扰，支持逐页翻页演示、一键复制/导出全课 Word 逐字稿与 PPTX（含演讲者备注）</sub><br /><br />
      <img src="./assets/screenshots/classroom-stage.png" alt="Qisi AI 授课演示与逐字授课稿" />
    </td>
  </tr>
</table>

---

## 🎯 为什么做 Qisi AI？

一线 K12 老师用通用大模型备课，通常面临 4 个真实断层：

| 传统通用 AI / 演示型多智能体工具的痛点 | Qisi AI 的产品解法 |
| :--- | :--- |
| **聊完即丢、格式散乱**：在对话框里让 AI 写教案只吐一段 Markdown，无法组件化精修，也无法归档提交教务处 | **对话即资产**：将「我的教案」注册为 Agent 原生工具，对话中生成/修订的教案自动结构化落库，内嵌可操作成果卡，一键导出标准 **Word (`.docx`)** 正式教案 |
| **跨教材串版、超纲幻觉**：不同版本教材（人教/北师大/沪科/苏科/统编等）的实验器材、编排顺序、符号习惯差异极大 | **K12 新版教材体系 + 智能追问**：内置小学至高中新版教材目录树与 5 维差异化约束；未提教材时按学科动态弹出单卡追问，并支持**同课异构一键换版本重构** |
| **每次都要重复交代班情与学段**：带多个年级/班级的老师反复输入“我是初二物理老师、人教版、平行班……” | **多套授课配置长期记忆**：教师备课档案支持保存多套年级/学科/教材配置一键切换，自动注入教案与课件引擎，践行**「档案优先免打扰」** |
| **AI 生成 PPT 排版崩坏**：圆标文字偏移、用字符 `{`/`}` 硬拼大括号压字、色块简笔画简陋、卡片底边溢出 | **4 层确定性视觉质检管线**：Prompt 视觉硬约束 + 后置确定性布局净化器（`sanitizeSlideElements`）+ KaTeX 预渲染 + 渲染层徽章/细条居中修复 |

---

## ✨ 核心能力

### 1. 「对话备课 ↔ 我的教案 ↔ 我的课件」双向闭环
- **统一真源（Single Source of Truth）**：无论从对话框口头提问、首页表单上传教材 PDF，还是在「我的教案」空白手建，底层全部共享同一套结构化 Schema、生成引擎与 PostgreSQL 数据表。
- **对话内嵌教案成果卡**：Agent 调完 `create_lesson_plan` / `update_lesson_plan` / `adapt_lesson_plan_textbook` 后，对话流自动渲染结构化预览卡片，提供 3 个零跳失操作：**在「我的教案」精修**、**直接导出 Word**、**在当前对话继续生成配套课件**。
- **双向关联**：由定稿教案启动课件生成后自动回写关联 ID，教案与课件可随时互跳。

### 2. K12 新版教材目录树、智能追问与「同课异构」
- **学段 → 学科 → 2024 新版教材 → 册次 → 单元/章节目录** 级联选择，覆盖小学、初中、高中全学科主流版本（人教版、统编版、北师大版、沪科版、苏科版、苏教版、外研版、译林版、鲁科版、教科版等），支持手动输入校本/地方教材，未指定时统一兜底为 **「新课标通用版」**。
- **5 维教材差异化强制约束**：
  1. 导入情境与经典演示实验贴合本版教材（绝不串版）；
  2. 严格遵守本册前置知识边界（不超纲）；
  3. 公式符号、单位与概念表述对齐教材原文；
  4. 板书与随堂例题呼应教材栏目风格（想想议议 / 迷你实验室 / 活动 / 做一做等）；
  5. 教案元数据、Word 顶部《课题信息表》及课件封面副标题显式标注教材版本与册次。
- **克制的 Agent 主动追问（`ask_user`）**：仅在生成新教案/新课件且属于 K12 学科时触发；已提教材、已传教材 PDF、班会/心理等非学科课、同轮已确认、或备课档案已有默认教材时全部免打扰；缺失时用**单张合并卡片**按学科动态推荐 4～5 个主流版本并一次性问完年级册次，确认后自动记入档案。
- **同课异构 · 一键换版本重构**：支持在教案页点「换版本重构」或在对话中说*“把这份人教版教案改成沪科版”*，按目标教材重做实验、前置边界与术语，独立派生新教案并保留原稿。

### 3. 模块化教案精修与 7 类教学控件
- 内置学习目标、子技能迷思诊断图谱、4 阶段课堂节拍、Tomlinson 三层差异化脚手架、启发式追问守则的完整增删改与排序；
- 提供 **7 类可自由拼装的教学控件**：`板书设计框（双栏主板书/副板书）`、`随堂例题卡（含难度/提示/解析）`、`教具准备清单（可勾选）`、`对比/量规表格`、`重难点提示框（4 种语义色）`、`分层课后作业（必做/选做/拓展）`、`自由文本模块`。

### 4. 纯单师授课演示与标准交付物一键导出
- **聚焦真实讲台**：彻底去除多智能体虚拟学生讨论、AI 配音与聚光灯干扰；授课演示区保留极简翻页与底部常驻 **「教师逐字授课稿」**（含字数统计与一键复制）。
- **三类开箱即用交付物**：
  - **标准 Word 教案（`.docx`）**：含正式《课题信息表》（含教材版本与册次章节）、子技能诊断表、教学环节表、分层脚手架与全部 7 类自定义组件；
  - **PPTX 课件（`.pptx`）**：每页自动携带完整演讲者逐字备注；
  - **全课逐字授课稿（`.docx`）**：自动汇总整节课每页讲稿、字数与预计讲授时长。

### 5. 多租户隔离、模板保护与高可靠性工程
- **Owner 级数据隔离**：所有教案、备课档案、课件、资料库严格按 `ownerId` 隔离，越权读写返回 `403` / `404`；系统内置示例教案受保护禁止删除，编辑保存时自动派生个人专属副本。
- **Durable Agent Runtime**：基于 PostgreSQL 租约协调后台执行与 SSE 事件回放，页面刷新/切换不中断任务；内置上下文自动压缩（Compaction）、滑动窗口接口限流与轻量化行为埋点（`/api/telemetry`）。

---

## 🏗️ 系统架构与全流程

### 系统分层架构

```mermaid
flowchart TB
    subgraph UI["前端工作台（Next.js 16 App Router + React 19 + Tailwind CSS）"]
        Home["教学创作台首页<br/>AI 对话备课 / 选教材胶囊 / 表单速建教案"]
        LP["我的教案工作台<br/>7类教学控件 / 同课异构 / Word 导出"]
        Stage["授课演示 & 课件精修<br/>@openmaic/renderer / 常驻逐字稿 / PPTX & Word 导出"]
        Profile["教师备课档案<br/>多套授课配置一键切换"]
    end

    subgraph Runtime["持久化 Agent 运行时（Durable Lease Worker + SSE）"]
        Context["5 层上下文拼装<br/>DSL 协议 + K12 教材规范 + 备课档案记忆 + 技能索引 + 能力门控"]
        Core["pi-agent-core ReAct 循环<br/>上下文自动压缩 + 顺序写锁 + 终止锁存器"]
        Tools["35+ 原生工具集（9 大模块）<br/>教案 CRUD / 教材重构 / 课件生成与补丁 / 资料库 / 历史检索 / ask_user"]
        Skills["Skill 渐进式披露引擎<br/>10 个精选 K12 课型 Skill + 后台工程规范 Skill"]
    end

    subgraph Pipeline["确定性内容与视觉质检引擎（@openmaic/generation）"]
        LPGen["结构化教案与同课异构引擎<br/>5 维教材差异约束 + JSON 容错修复"]
        SlideGen["单页课件生成子流水线<br/>Prompt 硬约束 → fixElementDefaults → sanitizeSlideElements → KaTeX"]
    end

    subgraph Storage["数据持久化层（PostgreSQL 16）"]
        PG_LP[("qisi_lesson_plans<br/>多租户教案 / 自定义组件 / 双向关联")]
        PG_Prof[("qisi_teacher_profiles<br/>多套授课预设长期记忆")]
        PG_Stage[("stages / scenes / sessions<br/>课件文档 / 对话事件树 / 租约状态")]
        PG_Tel[("qisi_telemetry_events<br/>核心行为埋点")]
    end

    UI <-->|REST API + SSE 实时流| Runtime
    Context --> Core
    Skills -.按需 read / 预加载.-> Core
    Core --> Tools
    Tools --> LPGen
    Tools --> SlideGen
    LPGen --> PG_LP
    SlideGen --> PG_Stage
    Runtime <--> PG_Prof
    Runtime --> PG_Tel
```

### 一次完整备课的端到端流转

```mermaid
sequenceDiagram
    actor Teacher as K12 教师
    participant UI as 前端工作台
    participant Agent as Durable Agent Runner
    participant DB as PostgreSQL (教案/档案/课件)

    Teacher->>UI: 输入需求（可选：点选教材胶囊 / 技能 / 上传教材 PDF）
    UI->>Agent: POST /api/agent/sessions + 订阅 SSE 事件流
    Agent->>DB: 读取教师备课档案（当前激活配置 + 备用配置）

    alt 未指定教材且档案为空（K12 新教案/新课件）
        Agent->>UI: 调用 ask_user 弹出单张合并卡片（按学科动态推荐新版教材 + 年级册次）
        Teacher->>UI: 点选确认（如：人教版 2024 新版 · 八年级下册）
        UI->>Agent: 回传选择并唤醒下一轮
        Agent->>DB: 自动记入教师备课档案（下次免追问）
    end

    alt 路径 A：生成 / 修改 / 换版本重构教案
        Agent->>DB: 调用 create_lesson_plan / update_lesson_plan / adapt_lesson_plan_textbook
        Agent->>UI: 渲染内嵌「教案成果卡片」（精修 / 导出 Word / 一键转课件）
    else 路径 B：生成配套课件与逐字授课稿
        Agent->>DB: create_stage（自动绑定唯一「主讲教师」角色）
        loop 逐页串行生成（首屏最快可见）
            Agent->>Agent: generate_scene → 视觉硬约束 → sanitizeSlideElements 防碰撞净化 → KaTeX
            Agent->>DB: 持久化单页课件 + 教师逐字授课稿
            Agent->>UI: SSE 实时推送右侧课件预览更新
        end
        Agent->>DB: update_lesson_plan 回写 linkedStageId 建立双向关联
    end

    Teacher->>UI: 授课演示 / 课件精修 / 导出 Word 教案 & PPTX & 全课逐字稿
```

---

## 🧰 Agent 工具与 K12 技能矩阵

### 9 大原生工具模块（35+ 工具）

| 模块 | 工具列表 | 核心职责 |
| :--- | :--- | :--- |
| **交互追问** | `ask_user` | 弹出交互式单选/多选卡片并挂起当前轮次（教材版本合并追问、页面大纲确认） |
| **我的教案 & 教材** | `list_lesson_plans`、`get_lesson_plan`、`create_lesson_plan`、`update_lesson_plan`、`adapt_lesson_plan_textbook`、`save_teacher_textbook` | 与「我的教案」共享同一结构化引擎与数据库；支持 7 类控件增量维护、同课异构换版本重构与自动记忆档案 |
| **课件建课与归档** | `create_stage`、`rename_stage`、`read_stage_outline`、`create_folder`、`move_to_folder`、`list_folder_stages` | 单师建课（自动锁定唯一主讲教师）、系列课大纲读取与文件夹整理 |
| **单页生成与逐字稿** | `generate_scene`、`list_scenes`、`generate_actions`、`duplicate_scene` | 生成幻灯片/测验/互动页 + 确定性布局净化 + 纯教师逐字授课稿 |
| **原子级课件精修** | `read_stage`、`patch_stage`、`grep_stage`、`edit_deck` | 基于 JSON Pointer 对单页元素执行 Schema 校验原子补丁与顺序写锁保护 |
| **教材 PDF 与资料库** | `list_materials`、`read_material`、`search_material`、`extract_material`、`wait_for_materials`、`use_material_media` + 5 个目录工具 | 解析上传的教材 PDF/讲义并提取真实插图嵌入课件 |
| **个人历史检索** | `search_classrooms`、`read_classroom`、`search_chats`、`read_chat` | 跨会话引用该教师历史课件与历史备课思路 |
| **技能发现与沉淀** | `read`、`create_skill`、`read_skill`、`patch_skill` | 渐进式加载 Skill 规范，支持教师将专属教研模板沉淀为个人 Skill |
| **按配置启用的增强工具** | `web_search`、`fetch_url`、`generate_image`、`generate_video`、`import_pptx`、`render_scene_preview` | 根据服务端密钥配置动态门控开放（如联网核对 2024 新教材目录与实验事实） |

### 10 个面向教师的精选 K12 课型 Skill（`/` 选择器可见）

<details>
<summary>点击展开完整 K12 课型 Skill 与后台工程规范清单</summary>

| Skill ID | 中文名称 | 适用教学场景 |
| :--- | :--- | :--- |
| `k12-core-literacy-planning` | 核心素养教学设计 | 对齐 2022 新课标学科核心素养、真实情境任务与表现性评价 |
| `understanding-by-design` | 理解本位设计（UbD） | 逆向教学设计（预期结果 → 评估证据 → 教学体验） |
| `exam-review-lesson` | 试卷讲评与错因诊断课 | 高频错题归因、典型错解辨析、变式迁移与防错清单 |
| `experiment-inquiry-lesson` | 理化生实验探究课 | 提出问题 → 猜想假设 → 控制变量/器材方案 → 误差分析与结论迁移 |
| `spiral-curriculum` | 螺旋式课程设计 | 同一大概念分阶段、由浅入深螺旋复现 |
| `curriculum-planner` | 系列课规划 | 单元整体与跨课时系列课统筹编排 |
| `lecture-style` | 大师讲授 | 主案例贯穿全课的高密度逻辑精讲与连贯逐字授课稿 |
| `pptx-import` | PPT 导入 | 导入已有 `.pptx` 课件重构版式并补写逐字授课稿 |
| `deep-research` | 深度调研 | 多源资料整合与深度专题备课 |
| `fact-check` | 事实核查 | 史实、公式、数据与课标引用严谨校验 |

**后台自动加载的工程与设计规范 Skill（不干扰教师前台选择）**：`stage-design`（单师建课与视觉质量法典）、`slide-craft`（1000×562.5 画布排版法则）、`slide-dsl` / `stage-dsl`（元素数据结构契约）、`pro-editing` / `page-clone`（精细补丁规范）。

</details>

---

## 🚀 快速开始

### 环境要求
- **Node.js** `>= 20`（推荐 22 LTS）
- **pnpm** `>= 9`
- **PostgreSQL** `>= 15`

### 1. 克隆并安装依赖

```bash
git clone https://github.com/iostreamwudi/qisi-ai.git
cd qisi-ai
pnpm install
```

### 2. 配置环境变量

复制环境变量模板并填写你的数据库与模型密钥：

```bash
cp .env.example .env.local
```

核心必填配置如下（其余可选配置见 `.env.example`）：

```env
# PostgreSQL 数据库连接（首次启动自动建表并完成平滑迁移）
DATABASE_URL=postgres://user:password@127.0.0.1:5432/qisi_ai

# 结构化教案与同课异构生成引擎密钥（火山方舟 / 兼容 OpenAI 协议模型）
ARK_API_KEY=your_ark_api_key_here

# 开启完整教师工作台、课件精修编辑器与 PPTX 导入能力
NEXT_PUBLIC_WORKBENCH_ENABLED=true
NEXT_PUBLIC_MAIC_EDITOR_ENABLED=true
NEXT_PUBLIC_ENABLE_PPTX_IMPORT=true
```

> **提示**：对话 Agent 驱动模型（OpenAI / DeepSeek / 豆包 / 通义 / Anthropic 等）既可通过环境变量配置，也可以在启动后直接在右上角「设置 → 模型服务」页面可视化配置。

### 3. 本地开发启动

```bash
# 先构建内部 workspace 包（渲染器与课件生成引擎）
pnpm --filter @openmaic/renderer build
pnpm --filter @openmaic/generation build

# 启动开发服务器
pnpm dev
```

访问 `http://localhost:3000/workspace` 即可进入 Qisi AI 教学创作台。

### 4. 生产环境编译与部署（Standalone 模式）

```bash
pnpm --filter @openmaic/renderer build
pnpm --filter @openmaic/generation build
pnpm build

# 以 Next.js standalone 方式运行
node .next/standalone/server.js
```

也支持直接使用项目根目录提供的 `Dockerfile` 与 `docker-compose.yml` 进行容器化部署。

---

## 📂 目录结构

```text
qisi-ai/
├── app/
│   ├── api/
│   │   ├── agent/                  # Durable Agent 会话、SSE 事件流、技能管理接口
│   │   ├── lesson-prep/            # 「我的教案」CRUD、Word 导出数据源与同课异构重构接口
│   │   │   └── [id]/adapt-textbook/# 同课异构 · 一键换教材版本重构 API
│   │   ├── teacher-profile/        # 多套授课配置长期记忆接口
│   │   └── telemetry/              # 轻量化行为埋点与统计接口
│   ├── workspace/                  # 教学创作台主入口（对话 / 我的教案 / 我的课件）
│   └── classroom/[id]/             # 授课演示与课件精修页面
├── components/
│   ├── qisi/                       # Qisi AI 自研核心业务组件
│   │   ├── LessonPrepWorkspace.tsx # 「我的教案」工作台（搜索/编辑/换版本/导出/转课件）
│   │   ├── LessonBlockEditor.tsx   # 7 类可视化教学控件编辑器
│   │   ├── LessonPlanChatCard.tsx  # 对话内嵌可交互教案成果卡片
│   │   ├── TextbookSelector.tsx    # K12 教材级联目录选择器 & 输入框快捷胶囊
│   │   ├── TeacherProfileDialog.tsx# 多套授课配置切换与长期记忆弹窗
│   │   └── QisiShellExtensions.tsx # 导航栏与首页教案沉淀区扩展
│   └── workbench/                  # 对话时间线、输入框工具栏、授课舞台与编辑器
├── lib/
│   ├── qisi/                       # Qisi AI 核心领域逻辑
│   │   ├── textbook-catalog.ts     # K12 新版教材目录树与 5 维差异化特征规则库
│   │   ├── ark-lesson-generator.ts # 结构化教案生成 & 同课异构换版本重构引擎
│   │   ├── lesson-prep-db.ts       # 多租户教案持久化与模板自动派生副本
│   │   ├── teacher-profile-db.ts   # 多套授课配置持久化与自动记忆
│   │   ├── export-lesson-docx.ts   # 标准 Word (.docx) 正式教案导出器
│   │   ├── export-script-docx.ts   # 全课逐字授课稿 (.docx) 导出器
│   │   └── rate-limit.ts           # 滑动窗口接口限流
│   └── server/agent-runtime/       # Durable Agent Runner 与 35+ 原生工具
│       └── lesson-plan-tools.ts    # 6 个教案与教材原生 Agent 工具 + 智能追问协议
├── packages/
│   ├── @openmaic/generation/       # 课件生成引擎 + slide-layout-sanitizer 确定性防碰撞净化器
│   └── @openmaic/renderer/         # 幻灯片画布渲染器（已修复圆标/胶囊/细条数字居中）
├── skills/agent-runtime/           # 10 个精选 K12 课型 Skill + 底层设计/编辑规范 Skill
└── assets/screenshots/             # 实机产品截图
```

---

## 🗺️ 路线图

- [x] 纯单师授课工作台重构（去除多角色讨论与语音干扰，强化教师逐字授课稿）
- [x] 「对话备课 ↔ 我的教案 ↔ 我的课件」原生工具双向打通与内嵌成果卡片
- [x] K12 新版教材目录树、Agent 按学科智能追问、多套授课档案与同课异构换版本重构
- [x] 7 类教案自定义控件 + 标准 Word 教案 / PPTX / 全课逐字稿导出
- [x] 幻灯片 4 层视觉质量保障管线（Prompt 约束 + 确定性布局净化器 + 渲染居中修复）
- [ ] 支持教师上传本地电子教材 PDF 并直接绑定至对应版本/册次目录实现零幻觉 RAG 引用
- [ ] 教研组协作空间（教案只读分享链接、教研员批注与同课异构横向对比视图）
- [ ] 支持将板书设计框一键同步生成课件末页板书总览图

---

## 📄 开源协议与致谢

- 本项目基于 [MIT License](./LICENSE) 开源。
- 底层课件 DSL、渲染器与基础运行时架构参考并基于 [OpenMAIC](https://github.com/THU-MAIC/OpenMAIC)（MIT License）与 `@earendil-works/pi-agent-core` 进行深度重构与单师 K12 场景二次开发，特此致谢。

<div align="center">
  <sub>Made with ❤️ by <a href="https://github.com/iostreamwudi">Wang Ruifeng</a> · <a href="https://forge.iamwudi.ltd/">个人作品集</a> · <a href="http://iamwudi.ltd/">在线体验 Qisi AI</a></sub>
</div>
