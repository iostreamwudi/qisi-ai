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

Every slide is generated independently from its `brief` + `design`. To make every K12 courseware feel **warm, cute, lively, and NEVER stiff or corporate**, ALWAYS obey these rules when writing `design`:

1. **Age-Adaptive Theme & Bundled Chinese Typography (按学段自动匹配可爱梯度)**
   - **小学 1–3 年级（默认「奶油童趣」`cream-playful`）**: Cream canvas `#FFFBF2`, warm cocoa ink `#43322D`, candy peach `#F48C56` + sky blue `#5BA8DF` + mint `#57B887`, large `r=20` rounded cards with soft warm shadows & dashed journal borders, **`ZCOOL KuaiLe` (站酷快乐体)** for titles/pills + **`LXGW WenKai` (霞鹜文楷)** for body & speech bubbles!
   - **小学 4–6 年级（默认「暖阳绘本」`sunny-storybook`）**: Warm apricot canvas `#FEF9EF`, honey `#E68A3E` + sprout green `#4E9F76`, `r=18` rounded cards, **`LXGW WenKai`** titles + **`Noto Sans SC`** body.
   - **初中 7–9 年级（默认「薄荷手账」`mint-journal`）**: Soft mint canvas `#F5FBF8`, mint teal `#2B9E82` + campus blue `#4E86D6` + soft coral `#ED8965`, `r=16` rounded cards, **`LXGW WenKai`** titles + **`Noto Sans SC`** body.
   - **数理实验通用（「清新校园」`fresh-campus`）**: Soft sky canvas `#F5F8FD`, `#3B82C4` + `#2EA38B`, `r=14` rounded cards.
   - **高中 10–12 年级（默认「柔和质感」`soft-refined`）**: Warm ivory `#FAF9F6`, slate blue `#3D6B8E` + warm gold `#B5844A`, `r=12` refined rounded cards, **`Noto Sans SC`** body + **`LXGW WenKai`** quotes.
   - If the teacher explicitly picked a style (e.g. `[课件视觉风格：奶油童趣]`), lock ALL slides in the deck to that exact theme!

2. **Use Built-In Cute Vector Stickers (`sticker:<id>`) — NEVER Fake Clip-Art with Primitive Rectangles!**
   - NEVER ask to draw pencils/erasers/apples/animals using rectangles or circles!
   - Instead, specify our **built-in 0-latency cute vector stickers** directly in `design`:
     - **Elementary math counting & word problems**: Specify evenly spaced rows of real cute stickers — `sticker:pencil`, `sticker:eraser`, `sticker:apple`, `sticker:orange`, `sticker:strawberry`, `sticker:banana`, `sticker:candy`, `sticker:balloon`, `sticker:flower`, `sticker:star`, `sticker:block`, `sticker:soccer`, `sticker:duck`, `sticker:storybook` — paired with clean rounded bar models & equation boxes!
     - **Elementary "想想议议 / 易错提醒 / 课堂闯关"**: Specify our cute owl mascot **`sticker:xiaosi-think` / `sticker:xiaosi-tip` / `sticker:xiaosi-cheer` / `sticker:xiaosi-star`** placed beside a **rounded speech bubble** (`roundMessage` with dashed border) instead of a stiff flat warning bar!
     - **Middle/High school & STEM**: Use crisp thematic stickers like `sticker:lightbulb`, `sticker:magnifier`, `sticker:beaker`, `sticker:magnet`, `sticker:globe`, `sticker:clock`, `sticker:ruler`, `sticker:notebook`, `sticker:check-badge`, `sticker:bell`, `sticker:trophy`, `sticker:rocket` sparingly as clean accents.

3. **Soft, Journal-Style Modules (拒绝直角硬盒子)**
   - Every content card uses generous rounded corners (`r=12–20px`) + soft floating warm shadow + pastel tint or subtle dashed border.
   - NEVER request ASCII curly braces (`{` / `}`) or rotated text brackets.
   - Keep **3–5 focal regions** per slide, concise bullets (≤ 25 Chinese chars per bullet; rich spoken explanation goes in the teacher script), `ShapeElement.text` (`align: "middle"`) for circle badges & wide pills, ≥ 20px card bottom padding, and ≥ 12px gap between stickers and text.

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
