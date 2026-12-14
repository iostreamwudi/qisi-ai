<div align="center">
  <img src="./assets/logo-horizontal.png" alt="Qisi AI" height="58" />

  <h1>Qisi AI — K12 教师智能备课与课件创作 Agent（v2.0 生产版）</h1>

  <p>
    <strong>面向国内 K12 真实课堂的纯单师 AI 备课、制课与双屏授课工作台</strong><br />
    打通「跨电脑同步账号 → 多模态备课与教案精修 → 确定性矢量教具课件 → WPS 双屏演讲者上课与全格式导出」全链路闭环
  </p>

  <p>
    <a href="https://iamwudi.ltd/">
      <img src="https://img.shields.io/badge/Live_Demo-https%3A%2F%2Fiamwudi.ltd-0e7490?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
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
    <a href="#-核心能力v20-生产级全栈能力">核心能力</a> •
    <a href="#-系统架构与全流程">系统架构</a> •
    <a href="#-agent-工具与-k12-技能矩阵">工具与技能</a> •
    <a href="#-快速开始">快速开始</a> •
    <a href="#-路线图">路线图</a>
  </p>
</div>

---

> **在线体验地址**：[https://iamwudi.ltd/](https://iamwudi.ltd/)（全站 HTTPS，免注册零门槛试用；点击左下角可 3 秒注册轻量云端账号，自动合并本机教案与课件，实现「办公室备课 → 教室电脑同步打开直接放」）

## 📸 界面一览

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. 教学创作台首页（AI 对话备课 + 教材胶囊 + 4 档班级难度）</strong><br />
      <sub>支持左下角云端同步与多套授课档案一键切换、级联选教材到章节、按基础/平行/培优/奥赛分层定制</sub><br /><br />
      <img src="./assets/screenshots/home-workspace.png" alt="Qisi AI 教学创作台首页" />
    </td>
    <td width="50%" valign="top">
      <strong>2. 「我的教案」生产级工作台（多模态上传 + 局部改写 + 本校 Word 克隆）</strong><br />
      <sub>支持 .docx/照片/Ctrl+V 截图 OCR 识别、分模块 AI 局部精修、原生 Word 可编辑公式（OMML）导出</sub><br /><br />
      <img src="./assets/screenshots/my-lesson-plans.png" alt="Qisi AI 我的教案工作台" />
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <strong>3. 授课演示、10 类内置矢量教具与 WPS 双屏演讲者模式</strong><br />
      <sub>分屏顶栏 4 组固定入口（主题换肤 / 创作工具 / 高清导出 / 上课），支持独立纯净观众投屏窗口与私密教师提词稿</sub><br /><br />
      <img src="./assets/screenshots/classroom-stage.png" alt="Qisi AI 授课演示与逐字授课稿" />
    </td>
  </tr>
</table>

---

## 🎯 为什么做 Qisi AI？

一线 K12 老师用通用大模型备课，通常面临 6 个真实痛点：

| 传统通用 AI / 演示型工具的痛点 | Qisi AI v2.0 的生产级解法 |
| :--- | :--- |
| **聊完即丢、公式乱码、学校模板不认**：只吐纯文本 Markdown，公式变 LaTeX 源码，不符合本校教务处表格格式 | **「我的教案」原生工具 + 原生 Word 公式（OMML）+ 本校模板克隆**：教案自动结构化落库，导出 Word 原生可编辑 `<m:oMath>` 公式，支持 3 套内置模板并可上传本校 `.docx` 自动克隆表头与栏目 |
| **跨教材串版、难度一刀切**：平行班与奥赛班讲同一套浅层内容，或不同教材（人教/北师大/沪科/统编）实验串版 | **2024 新版教材知识锚点 + 4 档班级难度 + 多模态第一真源**：内置学段/教材目录树与高频章节锚点，支持拍照/`Ctrl+V` 上传课本原页或奥赛压轴原题（标注「📖课本原页 / 📌原题必讲」），严格锁定真源不超纲 |
| **高年级数理 PPT 穿模、截断空卡、手绘地图违规**：大模型用原始像素坐标手拼单位圆/受力图/流程图易穿墙、易截断出空盒，AI 乱画中国地图有严重合规风险 | **10 类内置确定性矢量 SVG 教具 + 截断/空卡自动重试门禁**：内置合规标准中国地图（完整台湾省、海南岛、钓鱼岛及南海诸岛九段线附图）、世界地图、单位圆、公式生成链流程图、坐标系、受力图、电路图、几何图、数轴、线段图，支持生成引擎自动调用与教师实时调参 |
| **生成慢、改一页要重做整套**：串行画页等 2 分钟，其中一页字多或版式丑只能推倒重来 | **互动大纲先确认 + 3 路并发提速 + 单页快速急救**：新增 `generate_scenes_batch` 3 路并发提速 ~3 倍；单页支持一键「重画本页 / 精简字数 / 换黄金版式」（无损保留配图），随时拍照/贴图插入带分步揭示答案的典例精讲页 |
| **教室电脑缺字体跑版、提词稿投屏穿帮**：PPTX 换电脑打开字体乱跳；网页全屏打开提词稿全班都能看见 | **2 倍全高清零错位 PDF + WPS 同款双屏演讲者模式**：客户端以 `1920×1080` 锁定字体导出零跑版 PDF；双屏演讲者模式弹出 100% 纯净观众投屏窗口（`/present/[stageId]`），提词稿/下一页预告/计时器仅教师本机可见，激光笔/画笔/答案揭示 `BroadcastChannel` 零延迟镜像 |
| **办公室备完课、教室电脑打不开**：本地匿名数据无法跨设备同步 | **左下角轻量云端账号（免门槛试用 + 自动合并）**：无需短信/微信即可 3 秒注册，登录瞬间自动合并本机匿名教案与授课档案，跨电脑无缝同步 |

---

## ✨ 核心能力（v2.0 生产级全栈能力）

### 1. 跨电脑云端同步 & 左下角个人工作区
- **零门槛匿名试用 + 一键云端归并**：未登录照常使用全部核心功能；点击左侧边栏左下角头像区即可登录/注册云端账号（`scrypt` 哈希 + PostgreSQL Session），自动把本机已创建的匿名教案、课件与备课档案无损合并到账号名下。
- **全站常驻左下角收纳**：云端同步状态、个人备课档案（多套常任学科/教材/班级难度/本校模板）与授课配置切换统一收口在左下角，任意页面一键触达。

### 2. 生产级「我的教案」与多模态智能备课
- **2024 新版教材体系 + 4 档班级难度**：覆盖小学/初中/高中主流版本，支持 `🌱 基础巩固班 / 📘 常规平行班 / 🚀 实验培优班 / 🏆 竞赛/奥赛班` 差异化备课与「同课异构」一键换教材版本重构。
- **多模态素材上传 & 3 类意图标签**：支持上传 `.docx`（旧教案/题库）、`.pdf/.md/.txt`、课本/例题照片（`.jpg/.png/.webp`）及直接 `Ctrl+V` 粘贴截图（调用视觉模型 OCR 精确识别公式与题干），标注 **📖 课本原页 / 📌 原题必讲 / 📚 参考背景**。
- **分模块 `✨ AI 局部改写`（非破坏式预览）**：支持对学习目标、子技能、教学环节、分层脚手架、追问守则单独定向改写，先预览对比再决定「采纳替换」或「放弃撤销」。
- **生产级 Word（`.docx`）导出 + 本校模板克隆**：
  - 数学/物理公式通过 `temml + mathml2omml` 编译为 **Word 原生可编辑 `<m:oMath>` 公式对象**；
  - 内置 3 套标准模板（教务处表格式 / 新课标核心素养详案式 / 学生导学案式），并支持上传本校 `.docx` 自动解析表头与章节骨架、持久保存并套用导出。

### 3. 高可靠 K12 PPT 课件引擎 & 10 类确定性矢量教具
- **10 套教学黄金版式轮换 + 小/初/高强视觉分化**：
  - 小学（奶油童趣 / 暖阳绘本 + 36 套萌系矢量贴纸）、初中（薄荷手账 / 清新校园）、高中（柔和质感理性学术风，剔除杂乱装饰底圆与卡通波浪线）。
  - **高年级零截断门禁**：`maxOutputTokens` 下限提升至 `16,384`，叠加原始 JSON 截断检测、`detectSlideIntegrityIssues` 空卡门禁自动重试、防跨卡片穿墙飞线清洗。
- **10 类内置零延迟矢量教具与合规地图（支持生成自动调用 + 教师实时调参）**：
  - **地理地图**：合规标准中国地图（强制锁比，完整含台湾省、海南岛、钓鱼岛及右下角南海诸岛九段线附图，可开关长江黄河/秦岭淮河/胡焕庸线）、世界地理矢量地图（七大洲四大洋 + 赤道/回归线/极圈经纬网）。
  - **数学与思维**：**单位圆与三角旋转合成图**、**结构化公式生成链/流程图**、坐标系与函数图像（一次/二次/反比例/正弦）、标准几何图形（勾股/等腰/圆弦/梯形）、数轴与不等式解集、线段图/看图列式模型（平滑矢量大括号）。
  - **物理教具**：物理受力分析图（水平/斜面倾角 $\theta$ 滑块 + $G/N/f/F$ 与重力正交分解）、初/高中基础电路图（串/并联、开关通断、电流/电压表、电流方向）。
- **单页急救、随时插例题页与画布直贴**：
  - 顶栏 `🛠️ 创作工具` 支持单页一键 **重画本页 / 精简字数 / 换一套黄金版式**（无损保图）；
  - 支持随时拍照/`Ctrl+V` 贴图插入带 **`qisi-reveal` 点击分步揭示答案** 的典例精讲页；任意幻灯片页按 `Ctrl+V` 可直接把截图贴入画布。

### 4. WPS 同款双屏演讲者模式 & 全格式标准导出
- **WPS 双屏演讲者模式（`▶ 上课 → 演讲者模式`）**：
  - 自动弹出独立纯净观众投屏窗口（`/present/[stageId]`，零提词稿/零计时器），拖至投影仪/扩展屏全屏即可；
  - 教师笔记本端留作专业演讲者控制台：当前投屏镜像画布（支持 `L` 激光笔与 `P` 三色画笔实时零延迟镜像到大屏）、下一页预告、课堂计时器、带 `A-/A+` 字号调节的 **`🔒 仅教师可见` 私密逐字提词稿**，支持翻页笔同步翻页与分步揭示答案。
  - 提供「单屏纯净全屏」模式，适配教室单块希沃一体机，默认隐藏提词稿杜绝穿帮。
- **4 类生产级交付物**：
  1. **高清防错位 PDF（`.pdf`）**：浏览器端 `1920×1080` 2 倍全高清锁定字体、贴纸与矢量地图排版，教室电脑打开绝不跑版；
  2. **原生动画 PPTX（`.pptx`）**：自动为 SVG 贴纸/地图做 3x 高清光栅化、嵌入每页演讲者备注，并自动为典例解析块注入标准 OOXML `<p:timing>` 单击出现动画（PowerPoint / WPS / Keynote 通用）；
  3. **标准 Word 教案（`.docx`）**：含原生可编辑 OMML 公式与本校模板套用；
  4. **全课逐字授课稿（`.docx`）**：按页汇总讲稿与字数时长。

---

## 🏗️ 系统架构与全流程

```mermaid
flowchart TB
    subgraph UI["前端工作台（Next.js 16 App Router + React 19 + Tailwind CSS）"]
        Home["教学创作台首页<br/>AI 对话 / 教材胶囊 / 4 档难度 / 风格色卡"]
        LP["我的教案工作台<br/>多模态 OCR / 7 类控件 / AI 局部改写 / OMML Word"]
        Stage["授课演示 & 课件创作工具<br/>10 类矢量教具调参 / 单页急救 / 插例题页 / HD PDF & PPTX"]
        Presenter["WPS 双屏演讲者模式<br/>教师控制台 ⇄ BroadcastChannel ⇄ 纯净观众窗口 /present"]
        Sidebar["左下角账户区<br/>云端同步账号 / 个人备课档案 / 多套配置切换"]
    end

    subgraph Runtime["持久化 Agent 运行时（Durable Lease Worker + SSE + 防刷限流）"]
        Context["5 层上下文拼装<br/>DSL 协议 + K12 教材/难度锚点 + 备课档案 + 技能索引"]
        Core["pi-agent-core ReAct 循环<br/>上下文压缩 + 顺序写锁 + 3 路并发批处理"]
        Tools["40+ 原生工具集<br/>教案 CRUD / 同课异构 / generate_scenes_batch / 资料 OCR / ask_user"]
    end

    subgraph Engine["确定性内容、矢量教具与视觉门禁（@openmaic/generation）"]
        LPGen["结构化教案、局部改写与同课异构引擎<br/>2024 教材知识锚点 + ARK 视觉 OCR"]
        SlideGen["16K 课件生成子流水线<br/>10 套黄金版式 → 10 类 SVG 教具解析 → 截断/空卡重试门禁 → 防穿模清洗"]
    end

    subgraph Storage["数据持久化与运维保障（PostgreSQL 16 + HTTPS + 每日自动备份）"]
        PG_Auth[("qisi_accounts & sessions<br/>scrypt 凭证 + 匿名归并")]
        PG_LP[("qisi_lesson_plans<br/>多租户教案 / 自定义组件 / 双向关联")]
        PG_Prof[("qisi_teacher_profiles<br/>多套预设 / 班级难度 / 本校 Word 模板")]
        PG_Stage[("document_stages & scenes<br/>课件文档 / 事件流 / 租约状态")]
    end

    UI <-->|HTTPS + REST + SSE| Runtime
    Context --> Core --> Tools
    Tools --> LPGen & SlideGen
    LPGen --> PG_LP
    SlideGen --> PG_Stage
    Sidebar <--> PG_Auth & PG_Prof
    Runtime <--> PG_Prof
```

---

## 🧰 Agent 工具与 K12 技能矩阵

### 核心原生工具模块（40+ 工具）

| 模块 | 工具列表 | 核心职责 |
| :--- | :--- | :--- |
| **交互追问与大纲确认** | `ask_user` | 单卡合并追问教材/册次、新建课件逐页大纲一键确认 |
| **我的教案 & 教材** | `list_lesson_plans`、`get_lesson_plan`、`create_lesson_plan`、`update_lesson_plan`、`adapt_lesson_plan_textbook`、`save_teacher_textbook` | 与「我的教案」共享同一结构化引擎与数据库；支持 7 类控件、同课异构换版本重构与自动记入档案 |
| **批量并发与单页生成** | `create_stage`、`generate_scenes_batch`（3 路并发）、`generate_scene`、`generate_actions`、`list_scenes`、`duplicate_scene` | 3 路并发快速出整套课件 + 10 类内置确定性 SVG 教具自动渲染 + 截断/空卡自动重试 + 逐字授课稿 |
| **原子级课件精修** | `read_stage`、`patch_stage`、`grep_stage`、`edit_deck`、`render_scene_preview` | 基于 JSON Pointer 对单页元素精准微调与视觉检查 |
| **多模态资料与历史** | `list/read/search/extract_material`、`use_material_media`、`search_classrooms`、`search_chats` | 解析上传的教材 PDF/Word/图片并跨会话复用历史备课思路 |
| **技能发现与沉淀** | `read`、`create_skill`、`read_skill`、`patch_skill` | 按需加载 10 套精选 K12 课型 Skill 与后台排版规范 |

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

```bash
cp .env.example .env.local
```

核心必填配置如下：

```env
# PostgreSQL 数据库连接（首次启动自动建表并完成平滑迁移）
DATABASE_URL=postgres://user:password@127.0.0.1:5432/qisi_ai

# 结构化教案、视觉 OCR、单页急救与同课异构密钥（火山方舟 / OpenAI 兼容协议）
ARK_API_KEY=your_ark_api_key_here

# 并行课件生成并发度（默认 3，可按 API 配额调整）
PARALLEL_SCENE_CONCURRENCY=3

# 开启完整教师工作台、课件精修编辑器与 PPTX 导入
NEXT_PUBLIC_WORKBENCH_ENABLED=true
NEXT_PUBLIC_MAIC_EDITOR_ENABLED=true
NEXT_PUBLIC_ENABLE_PPTX_IMPORT=true
```

### 3. 本地开发与生产构建

```bash
# 构建内部 workspace 包（渲染器与课件生成引擎）
pnpm --filter @openmaic/renderer build
pnpm --filter @openmaic/generation build

# 本地开发
pnpm dev

# 或生产 Standalone 构建运行
pnpm build
node .next/standalone/server.js
```

访问 `http://localhost:3000/workspace` 即可进入 Qisi AI 教学创作台。

---

## 📂 核心目录结构

```text
qisi-ai/
├── app/
│   ├── api/
│   │   ├── auth/                   # 轻量云端账号注册/登录/登出/匿名自动合并 API
│   │   ├── agent/                  # Durable Agent 会话、SSE 事件流、防刷限流
│   │   ├── lesson-prep/            # 教案 CRUD、同课异构、AI 局部改写、本校 .docx 模板解析
│   │   ├── stages/[id]/rescue-slide/ # 单页急救（重画/精简/换版式）与拍照插例题页 API
│   │   ├── teacher-profile/        # 多套授课档案、4 档班级难度与学校模板持久化
│   │   └── telemetry/              # 行为埋点接口
│   ├── present/[stageId]/          # WPS 双屏模式专属纯净观众投屏窗口（零提词稿）
│   └── workspace/                  # 教学创作台主入口
├── components/
│   ├── qisi/                       # Qisi AI 自研业务组件
│   │   ├── AccountAuthDialog.tsx   # 左下角云端同步登录/注册弹窗
│   │   ├── LessonPrepWorkspace.tsx # 我的教案工作台（多模态上传 / 局部改写 / Word 导出）
│   │   ├── LessonProductionControls.tsx # 4 档难度选择器 / 3+1 Word 模板菜单 / 局部改写触发器
│   │   ├── SlideProductionToolbar.tsx   # 分屏顶栏「创作工具」与「上课」入口 + Ctrl+V 贴图
│   │   ├── SubjectAssetDrawer.tsx  # 10 类内置矢量教具与合规地图抽屉（含实时调参）
│   │   ├── ClassroomFullscreenPlayer.tsx # WPS 双屏演讲者控制台 & 单屏纯净全屏
│   │   └── SlideStyleControls.tsx  # 5 套 K12 视觉风格色卡与一键换肤
│   └── workbench/                  # 工作台容器、左下角账户区、对话流与舞台编辑器
├── lib/qisi/                       # 核心领域引擎（教案、鉴权、OCR、OMML Word、HD PDF、PPTX 动画、双屏同步）
└── packages/@openmaic/generation/  # 10 类共享矢量 SVG 教具库、10 套黄金版式、截断/空卡质检门禁与清洗器
```

---

## 🗺️ 路线图

- [x] **v1.0**：纯单师授课工作台、对话↔我的教案↔我的课件双向闭环、K12 教材目录树与同课异构
- [x] **v1.1**：分学段 5 套奶油手账/绘本视觉风格、36 套萌系矢量贴纸与存量一键换肤
- [x] **v2.0（当前生产版）**：
  - [x] 全站 HTTPS、每日数据库自动备份、轻量级跨电脑同步账号（左下角收口 + 匿名自动合并）
  - [x] 4 档班级教学难度、多模态 `.docx`/照片/`Ctrl+V` OCR 识图、分模块 AI 局部改写
  - [x] 原生可编辑 Word OMML 公式导出 + 3 套内置模板 + 本校 `.docx` 模板克隆
  - [x] 10 套黄金版式、3 路并发 `generate_scenes_batch`、16K 输出与截断/空卡自动重试门禁
  - [x] 10 类内置确定性矢量教具（含合规标准中国地图、世界地图、单位圆、公式流程图）+ 实时调参
  - [x] 单页急救、拍照插例题页、画布直贴 `Ctrl+V`、点击分步揭示（网页 + 原生 PPTX 动画）、2x 高清 PDF、WPS 同款双屏演讲者模式
- [ ] **v2.1（规划中）**：单屏希沃一体机场景「手机微信扫码私密提词器 + 无线翻页笔」
- [ ] **v2.2（规划中）**：教研组协作空间（教案只读分享、教研员批注与公开课资源库）

---

## 📄 开源协议与致谢

- 本项目基于 [MIT License](./LICENSE) 开源。
- 底层课件 DSL、渲染器与基础运行时架构参考并基于 [OpenMAIC](https://github.com/THU-MAIC/OpenMAIC)（MIT License）与 `@earendil-works/pi-agent-core` 进行深度重构与单师 K12 生产场景二次开发，特此致谢。

<div align="center">
  <sub>Made with ❤️ by <a href="https://github.com/iostreamwudi">Wang Ruifeng</a> · <a href="https://forge.iamwudi.ltd/">个人作品集</a> · <a href="https://iamwudi.ltd/">在线体验 Qisi AI</a></sub>
</div>
