# Golden shape — ota-scene-reconstruct

The show-me skeleton is the shape a **new run** must match. The three older sample reports remain shape notes for evidence handling. They are not an automated DLT engine, not a golden-file diff harness, and not a license to copy their sentences onto a new log. Binary logs stay outside git. Rule text stays in `docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` (DRAFT v1.2.5). On conflict, §7.2 overrides §7.1 which overrides earlier sections. The procedure that must produce this shape is `SKILL.md`.

Reports written before v1.1 sometimes use draft deviation names from their own pressure-test notes. New runs use the ids §7.1 actually adopted (`D-ACCEPT-STALL`, `D-POLL-NOTIMEOUT`, `D-LOG-CONTRADICT`, `D-WAIT-BURST`, and R-GAP-13…18) and, as the latest override layer, the §7.2 ids (`D-APPROVAL-STALL`, `D-ROLLBACK-MASKED`, `D-STATE-MIX`, `D-DM-WAIT`, `D-FINISH-FAIL`, and R-GAP-19…27).

A **new run** writes `report.md` with the business sections first and the technical appendix after them. Normative placement is DRAFT v1.2.4 §0.1 in `docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` (byte copy of the architect file). `report-v1.2.4-layout-skeleton.md` is a placeholder template, not a real report. Do not paste another log's sentences onto this one.

- The first heading is `# <verdict> · HIGH|MED|LOW`. Blind mode may put the quality table and the campaign/task table before that H1, and the whole-case grade stays ≤ MED (R-GAP-18).
- A meta table follows the H1. The four key names stay `taskId / 战役`, `时间窗 + 时区依据`, `模式`, `包内模块`, and each value is short. Rule ids, raw counts, the long technical verdict, and the grade-ceiling explanation sit in an appendix side note.
- `## 正文` then `### 结论`, `### 关键时间线`, optional `### 要点时序图`, `### 依据`, `### 还不确定`, `### 下一步`, in that order, in plain language. Those five prose subsections do not contain `R-GAP`, `H-`, `D-`, or `E/X/C/K`, and they do not raise a grade. The H1 is the only `#` heading. `### 结论` and `### 依据` do not repeat one sentence, and they do not narrate the writing process. `(A#)` pointers are allowed.
- Optional `### 要点时序图` immediately after the key timeline: one business sentence, then at most one shorter `sequenceDiagram`. Participants may equal the coverage set. Messages and observations are a semantic subset. A short label may compress evidenced behavior or a result. A function, interface, or symbol that the log already names keeps that name and case; do not coin a business or stage name in its place. If no function is named, keep the original log phrase and evidenced state. The A number, endpoints, direction, order, and meaning stay the same. A local success is not the whole task finishing. An end-state note stays a note. Dropping an intermediate does not create a new direct call. A same-window note stays a note. The label map lives in the appendix. If the shorter diagram would be a copy of the full chart, omit it. `autonumber` is optional.
- Before either diagram, normalize to confirmed project components. APID, pid, and CTID do not define a component. A context alias does not add a lifeline and is not a certified submodule. Count only after normalization; under 2, write `（无足够 A 硬事实时序，跳过 mermaid）` and draw neither fence. Internal observations are `Note over` the parent. A child lifeline needs code or architecture evidence and a proven parent boundary, and is not the parent's peer. No box as a stand-in. The same pid does not prove same or different components.
- `## 附录`, then the literal `##` headings: `## 路径（期望 vs 观测）` with one path diff or the skip line `（无足够跳变对照，跳过 path diff）`; `## A 硬事实` through `## E 天花板`; `## 下一包`. Do not demote those headings to `###`.
- `### 时序（完整）` after the A list and before `## B 推断`: one coverage `sequenceDiagram`, or the skip line `（无足够 A 硬事实时序，跳过 mermaid）`. That diagram still covers the main-timeline A facts. Name omitted historical A ids before the fence.

A hand reflow of one uploaded report, not a model regeneration, is `examples/a19g-8766-hand-reflow.md` next to `examples/a19g-8766-original.md`.

The pv-093 show-me skeleton and the three narrative samples below may predate this layout. A historical sample with no `## 正文`, or with the coverage diagram under `### 时序` instead of `### 时序（完整）`, is not a regression fail. New runs follow the skeleton above.

From DRAFT v1.2.1 (§0.1), reconstructions write `report.md`. When A has ≥1 timed hard fact and ≥2 actors, that file includes one mermaid `sequenceDiagram` after A and before B (actors taken from A only). When those conditions do not hold, the run writes the one-line skip `（无足够 A 硬事实时序，跳过 mermaid）` and no diagram. v1.2.3 placed that coverage diagram under `### 时序`. New runs place it under `### 时序（完整）`. The coverage obligation is unchanged.

From DRAFT v1.2.2 (§0.1 hard syntax), that diagram must parse and must cover the main-timeline A facts. Good shape uses `Note over A,B:` (exactly one or two actors), for example `Note over UCM,CSM: 无序/同窗`. A three-actor `Note over` is a **fail / regression against V11**: `Note over UCM,CSM,OtaClient:` is illegal (`Expecting 'TXT', got ','`). Same-window actors beyond two are split into multiple Notes, or the note names only the two endpoints. A bare `#` in message or Note text is the same fail.

**Fail / regression against the presentation layout** (do not copy these):

- A key-action diagram that repeats the coverage diagram unchanged, or a short label that changes sender, receiver, direction, order, or meaning. A `DoCancel success` line labeled as the whole task having finished cancelling is the same fail.
- A CTID or context alias drawn as its own lifeline, a child drawn as a peer of its parent, or a box used where only a context string exists.
- A meta cell that holds a rule id, a raw count, or the long technical verdict, or a key-diagram lead that explains participants and the writing process instead of one business sentence.
- A key-action arrow between two participants that the coverage diagram only connects through an omitted intermediate.
- A same-window `Note over` rewritten as ordered arrows.
- Business subsections that contain `R-GAP`, `H-`, `D-`, or `E/X/C/K`, or that state a higher grade than the H1.
- Demoting `## 路径（期望 vs 观测）` or `## A 硬事实` … `## E 天花板` to `###`.

**Fail / regression against V12** (do not copy these):

- No leading `#` verdict. The first heading is not `# <verdict> · HIGH|MED|LOW`. A blind quality table or task table may precede that H1; it does not replace it.
- An empty diff fence when the skip line is required. If A cannot assert a hop deviation, write `（无足够跳变对照，跳过 path diff）` and do not open a ` ```diff ` block.
- A `+` line that invents a hop A does not contain. Space lines and `+` lines must correspond to A. An unobserved hop is a `-` line, or it is omitted.

## pv-093 — mute busy, Accept, progress 0

- Chinese narrative: `docs/domain/ota-scene-reconstruct/samples/pv093/RECONSTRUCT-pv093-mute-ccu-zh.md`
- English evidence trail: `docs/domain/ota-scene-reconstruct/samples/pv093/RECONSTRUCT-pv093-mute-ccu.md`

Headings predate the literal `A 硬事实` … `E 天花板` titles (一句话 / 硬事实 / 推断 / 缺口 / 备选 / 天花板, and the English HARD FACTS / INFERRED / UNKNOWN / ceiling) and predate the show-me layout. Evidence those files still show:

- Timestamped hard facts with indexes, including a pre-window `callback in` without `out`.
- Inferences that separate a HIGH stall from a MED mechanism.
- Gaps that forbid OTAM-policy claims (no OTAM log).
- More than one alternate scene.
- A ceiling split into in-process / cross-module / vehicle.

Direction the skill must stay compatible with (spec V3), not a transcript to reuse: mute = busy and therefore reachable; install Accept did not start flashing; the pinning D-PAIR is before the customer window. Household percentages in the Chinese ceiling table are not the grade; the grade is HIGH / MED / LOW.

## A19-G — task switch during the 60s wait

`docs/domain/ota-scene-reconstruct/samples/a19g/RECONSTRUCT-a19g-task-switch-zh.md`

Evidence this file still shows (layout predates show-me):

- Observation-quality table, then a task-segment table, then **A 硬事实**, **B 推断** (E/X/C/K and min), **C 缺口**, **D 备选场景**, **E 天花板** (模块内 / 跨模块 / 整车), then a next-package list whose P0 is OTAM + Master.
- In-file success contrast (cancel that did return to IDLE) used as **C**, not as proof that every cancel returns to IDLE.
- Cancel return "success" kept distinct from IDLE (spec V5; skill inequality cancel success ≠ IDLE). Grades on the unbound cancel attribution stay ≤ MED.

## Blind four-module DLT — no problem description

`docs/domain/ota-scene-reconstruct/samples/blind1/RECONSTRUCT-blind-zh.md`

Blind-mode shape (spec V6, R-GAP-18):

- Quality section before any conclusion, including lossy-extract rejection and uptime-over-storage-time.
- Campaign / taskId table before the main story. Campaigns are not mixed.
- **A** through **E**, with the case-level claim held to MED because there is no problem description.
- An explicit "what blind mode can and cannot say" block. That block is preamble around the contract, not a replacement for A–E.

`docs/domain/ota-scene-reconstruct/samples/blind1/dltparse.py` records how that sample was turned into lossless text. Do not treat the script as part of this skill's runtime, and do not treat `strings` / partial timeline output as **A 硬事实** (R-GAP-17).
