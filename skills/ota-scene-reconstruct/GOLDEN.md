# Golden shape — ota-scene-reconstruct

These three sample reports are **shape** expectations for a finished reconstruction. They are not an automated DLT engine, not a golden-file diff harness, and not a license to copy their sentences onto a new log. Binary logs stay outside git. Rule text stays in `docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` (DRAFT v1.2.2). On conflict, §7.2 overrides §7.1 which overrides earlier sections. The procedure that must produce this shape is `SKILL.md`.

Reports written before v1.1 sometimes use draft deviation names from their own pressure-test notes. New runs use the ids §7.1 actually adopted (`D-ACCEPT-STALL`, `D-POLL-NOTIMEOUT`, `D-LOG-CONTRADICT`, `D-WAIT-BURST`, and R-GAP-13…18) and, as the latest override layer, the §7.2 ids (`D-APPROVAL-STALL`, `D-ROLLBACK-MASKED`, `D-STATE-MIX`, `D-DM-WAIT`, `D-FINISH-FAIL`, and R-GAP-19…27).

From DRAFT v1.2.1 (§0.1), a **new run** writes `report.md`. When A has ≥1 timed hard fact and ≥2 actors, that file includes one mermaid `sequenceDiagram` after A and before B (actors taken from A only). When those conditions do not hold, the run writes the one-line skip `（无足够 A 硬事实时序，跳过 mermaid）` and no diagram. The three samples below predate that shape. A sample that has no diagram is not a regression fail.

From DRAFT v1.2.2 (§0.1 hard syntax), that diagram must parse and must cover the main-timeline A facts. Good shape uses `Note over A,B:` (exactly one or two actors), for example `Note over UCM,CSM: 无序/同窗`. A three-actor `Note over` is a **fail / regression against V11**: `Note over UCM,CSM,OtaClient:` is illegal (`Expecting 'TXT', got ','`). Same-window actors beyond two are split into multiple Notes, or the note names only the two endpoints. A bare `#` in message or Note text is the same fail.

## pv-093 — mute busy, Accept, progress 0

- Chinese narrative: `docs/domain/ota-scene-reconstruct/samples/pv093/RECONSTRUCT-pv093-mute-ccu-zh.md`
- English evidence trail: `docs/domain/ota-scene-reconstruct/samples/pv093/RECONSTRUCT-pv093-mute-ccu.md`

Headings predate the literal `A 硬事实` … `E 天花板` titles (一句话 / 硬事实 / 推断 / 缺口 / 备选 / 天花板, and the English HARD FACTS / INFERRED / UNKNOWN / ceiling). The shape to match:

- Timestamped hard facts with indexes, including a pre-window `callback in` without `out`.
- Inferences that separate a HIGH stall from a MED mechanism.
- Gaps that forbid OTAM-policy claims (no OTAM log).
- More than one alternate scene.
- A ceiling split into in-process / cross-module / vehicle.

Direction the skill must stay compatible with (spec V3), not a transcript to reuse: mute = busy and therefore reachable; install Accept did not start flashing; the pinning D-PAIR is before the customer window. Household percentages in the Chinese ceiling table are not the grade; the grade is HIGH / MED / LOW.

## A19-G — task switch during the 60s wait

`docs/domain/ota-scene-reconstruct/samples/a19g/RECONSTRUCT-a19g-task-switch-zh.md`

Closest shape to the contract:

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
