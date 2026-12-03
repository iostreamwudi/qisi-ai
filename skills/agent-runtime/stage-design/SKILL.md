---
name: stage-design
title: "课堂与课件设计"
description: The baseline method for building ONE pure single-teacher lesson courseware deck (课件与逐字授课稿) with this runtime. Covers deck planning, cohesive editorial slide design briefs, anti-clutter visual rules, page-by-page generation order, and completion verification. Load this before generating or rebuilding any courseware deck from scratch.
---

# Building one single-teacher courseware deck

A stage is one lesson courseware deck: one settled page plan, one unified visual system, and a complete sequence of slides/quizzes accompanied by detailed verbatim teacher scripts (`教师逐字授课稿`).

A K12 topic skill (`k12-core-literacy-planning`, `exam-review-lesson`, `experiment-inquiry-lesson`, `understanding-by-design`, `lecture-style`, …) shapes the pedagogical arc; this skill governs the build sequence and slide visual quality floor.

Nothing here applies to a stage that already has persisted pages. An existing stage is edited, not rebuilt from scratch (see `pro-editing` and `slide-craft`).

## The build sequence

Build a NEW stage only when there are no persisted pages yet. Then, in this order:

1. **Plan the lesson deck in the conversation.**
   This workspace is a **pure single-teacher lesson-prep studio (纯教师备课工作台)** with ONLY ONE role: the Teacher (`主讲教师`). Propose the page plan — each page with its `title`, `type` (default to `slide` for teaching slides and `quiz` for classroom check/practice questions; ONLY include `interactive` or `pbl` if explicitly requested) and `brief` (teaching intent and concise content outline) — in page order.
   Settle **one cohesive editorial visual style** for the entire deck in the same plan:
   - Calm light canvas (`#faf8f4` warm ivory or `#f8fafc` crisp off-white)
   - White content cards (`#ffffff`) with subtle 3px top or left accent bars
   - High-contrast dark slate ink (`#1e293b` titles, `#334155` body, `#64748b` captions)
   - 1 primary brand color (e.g., deep teal `#0e7490`) + at most 1–2 muted semantic accents (e.g., warm amber `#d97706` for pitfalls/warnings, emerald `#059669` for summary/key takeaways)
   - Fixed typography hierarchy (`32–36px` title, `20–24px` section heading, `16–18px` body, `14px` caption) and generous whitespace (≥ 25% open space).
   - **Page 1 (Cover slide)** must explicitly show the confirmed K12 textbook edition & volume/chapter as a clean subtitle badge (or `新课标通用版` if unspecified).
   Settle the plan with the user through `ask_user` before creating anything, UNLESS the user already provided a finalized lesson plan / complete page structure or explicitly asked to generate directly.
2. **`create_stage`** with the settled course title (pass `folderId` when part of a series). From here on, pass the returned `stageId` to every stage tool.
3. **Single Teacher Role (Automatic — NEVER call `set_roster` or TTS/voice tools).**
   `create_stage` automatically initializes the sole **Teacher (`主讲教师`)** role. There are NO virtual students, NO teaching assistants, NO multi-agent discussions, and NO audio/TTS synthesis. Move straight from `create_stage` to generating Page 1 with `generate_scene`.
4. **`generate_scene` for EACH settled page, in ascending order** — one page per call.
   Pass the page's settled `title`, `type`, `brief`, and for every `slide`, pass a crisp `design` brief that obeys the **Slide Visual Quality Law** below.
   To show an extracted textbook figure or real image, call `use_material_media` first and pass `{ src, description, width, height }` in `media`.
   **First page first**: persist Page 1 as early as possible so the teacher immediately sees the courseware taking shape.
5. **`list_scenes`** to verify every settled page is actually persisted and check each page's verbatim teacher script (`actions`) is non-empty and aligned to the slide content.

## Slide Visual Quality Law (`design` Brief Discipline — CRITICAL)

Every slide is generated independently from its `brief` + `design`. Bad `design` briefs produce messy, overlapping slides. Always enforce these rules when writing `design`:

1. **NEVER request hand-drawn physical clip-art (严禁要求用形状画实物简笔画)**
   - NEVER write `design` instructions like *"draw 3 pencils and 2 erasers using shapes"* or *"draw apples/beakers/people with rectangles and circles"*. Primitive shapes stacked into fake drawings always look crude and misaligned.
   - Instead, specify **clean pedagogical visual diagrams**:
     - For elementary/middle-school math quantities & part-part-whole problems (如看图列式、大括号求总数与部分): specify a **clean segmented strip/bar model (条形图/线段图)** — two cleanly aligned colored bars (`已知部分 A` | `已知部分 B`) paired with a clean total span bar (`总数：？`) below, or uniform aligned counter blocks + crisp equation box!
     - For processes / steps: **3 equal-width step cards** connected by thin `LineElement` arrows (60px gap) with centered circular number badges (`ShapeElement.text`).
     - For comparisons / error diagnosis: **2-column comparison cards** (e.g., 常见错解 vs 规范解法) or a clean **`TableElement`**.
     - For formulas & derivations: dedicated **`LatexElement`** blocks inside a highlighted formula card.
     - For data trends: **`ChartElement`**.
2. **NEVER request ASCII curly braces (`{` / `}`) or text-art brackets**
   - NEVER ask for rotated `{` or `}` characters to simulate a horizontal curly brace (`大括号`). `TextElement` does NOT rotate and broken braces crash straight into text below. Use clean segmented bar models or orthogonal `LineElement` brackets + centered pill badges instead.
3. **Keep density airy & cards generously padded**
   - Maximum **3–5 focal regions** per slide; keep bullet text concise (≤ 25 Chinese characters per bullet; put rich verbal explanation in the teacher's verbatim script, NOT crammed onto the slide!).
   - Explicitly specify in `design`: **all circle badges (`1/2/3/?`) use `ShapeElement.text` (`align: "middle"`), every card reserves ≥ 20px bottom inner padding, and stacked text blocks keep ≥ 14px vertical gap.**
4. **Stay inside safe canvas margins**
   - Canvas is `1000 × 562.5 px`; keep all elements within `[50, 950]` horizontally and `[45, 515]` vertically.

## When `generate_scene` fails

Track attempts by `stageId + order`:
- For deterministic failures, do not repeat the identical call.
- For `invalid-model-output`, simplify the `design` layout (fewer shapes, cleaner 2-column or 3-card structure) without losing teaching intent, and retry once.
- If the retry fails, continue with remaining pages and report any gap clearly at wrap-up.

## Before you call the stage done

1. Verify every settled page is persisted via `list_scenes`.
2. If this courseware was created from a lesson plan in「我的教案」, call `update_lesson_plan` with `linkedStageId` to bind the lesson plan and courseware two-way.
3. Close with a concise Chinese summary: total pages built, textbook edition applied, key visual highlights, and next-step options (e.g., 授课演示、课件精修、导出 PPTX 或导出全课 Word 逐字稿).
